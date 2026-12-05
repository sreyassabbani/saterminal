import { cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

type TimeMetrics = {
  realMs: number;
  userMs: number;
  systemMs: number;
  maxRssBytes: number;
  peakFootprintBytes: number;
  instructions: number;
  cycles: number;
};

type InteractiveMetrics = {
  startupMs: number;
  interactionMs: number;
  idleCpuMs: number;
  interactionCpuMs: number;
  homeRssBytes: number;
  homeFootprintBytes: number;
  idleRssBytes: number;
  idleFootprintBytes: number;
  practiceRssBytes: number;
  practiceFootprintBytes: number;
  maxObservedRssBytes: number;
  peakFootprintBytes: number;
  terminalBytes: number;
};

type CliMetrics = TimeMetrics & { command: string };

type ReleaseResult = {
  label: string;
  executable: string;
  version: string;
  testData: string;
  installedBytes: number;
  interactive: InteractiveMetrics[];
  cli: CliMetrics[];
};

type BenchmarkResult = {
  generatedAt: string;
  host: { model: string; macOS: string; architecture: string; commit: string };
  settings: { trials: number; cliTrials: number; terminal: string; oldDataBytes: number; newDataBytes: number };
  old: ReleaseResult;
  new: ReleaseResult;
};

export type Summary = {
  median: number;
  p95: number;
  mad: number;
  min: number;
  max: number;
};

type Options = {
  old: string;
  new: string;
  oldData: string;
  newData: string;
  trials: number;
  output: string;
};

const expectScript = new URL("./benchmark-tui.exp", import.meta.url).pathname;

export function percentile(values: readonly number[], quantile: number): number {
  if (!values.length) throw new Error("cannot summarize an empty sample");
  const sorted = [...values].sort((left, right) => left - right);
  const position = (sorted.length - 1) * quantile;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

export function summarize(values: readonly number[]): Summary {
  const median = percentile(values, 0.5);
  return {
    median,
    p95: percentile(values, 0.95),
    mad: percentile(values.map((value) => Math.abs(value - median)), 0.5),
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

async function main(): Promise<void> {
  const options = parseOptions(Bun.argv.slice(2));
  validateOptions(options);
  const workspace = mkdtempSync(join(tmpdir(), "saterminal-benchmark-"));
  const cliTrials = options.trials * 2;

  try {
    const releases = [
      createRelease("0.6.8", options.old, options.oldData),
      createRelease("0.6.9", options.new, options.newData),
    ];
    console.log(`Warm-up: ${releases.map((release) => `${release.label} (${release.version})`).join(" vs ")}`);
    for (const release of releases) runInteractiveTrial(release.executable, release.testData, workspace, `warmup-${release.label}`);

    const interactive = new Map(releases.map((release) => [release.label, [] as InteractiveMetrics[]]));
    for (let trial = 0; trial < options.trials; trial++) {
      const order = trial % 2 === 0 ? releases : [...releases].reverse();
      for (const release of order) {
        console.log(`Interactive ${trial + 1}/${options.trials}: ${release.label}`);
        interactive.get(release.label)!.push(runInteractiveTrial(
          release.executable,
          release.testData,
          workspace,
          `${release.label}-${trial}`,
        ));
      }
    }

    const cli = new Map(releases.map((release) => [release.label, [] as CliMetrics[]]));
    const cliCommands = [["--version"], ["--help"], ["stats", "--json"]];
    for (let trial = 0; trial < cliTrials; trial++) {
      const order = trial % 2 === 0 ? releases : [...releases].reverse();
      for (const release of order) {
        for (const args of cliCommands) {
          cli.get(release.label)!.push(runCliTrial(
            release.executable,
            args,
            release.testData,
            workspace,
            `${release.label}-${trial}-${args.join("-")}`,
          ));
        }
      }
    }

    const [oldResult, newResult] = releases.map((release) => ({
      ...release,
      interactive: interactive.get(release.label)!,
      cli: cli.get(release.label)!,
    }));
    const result: BenchmarkResult = {
      generatedAt: new Date().toISOString(),
      host: hostDetails(),
      settings: {
        trials: options.trials,
        cliTrials,
        terminal: "80x24 xterm-256color",
        oldDataBytes: directoryBytes(options.oldData),
        newDataBytes: directoryBytes(options.newData),
      },
      old: oldResult,
      new: newResult,
    };

    mkdirSync(dirname(options.output), { recursive: true });
    writeFileSync(options.output, `${JSON.stringify(result, null, 2)}\n`);
    const markdownPath = options.output.replace(/\.json$/i, "") + ".md";
    writeFileSync(markdownPath, renderMarkdown(result));
    console.log(`Raw results: ${options.output}`);
    console.log(`Summary: ${markdownPath}`);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
}

function parseOptions(args: string[]): Options {
  const values = new Map<string, string>();
  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index];
    const value = args[index + 1];
    if (!flag?.startsWith("--") || value === undefined) throw new Error(`invalid argument near ${flag ?? "<end>"}`);
    values.set(flag.slice(2), value);
  }
  const stamp = new Date().toISOString().replaceAll(":", "-").replace(/\.\d{3}Z$/, "Z");
  const sharedData = values.get("test-data");
  return {
    old: resolve(required(values, "old")),
    new: resolve(required(values, "new")),
    oldData: resolve(values.get("old-data") ?? sharedData ?? required(values, "old-data")),
    newData: resolve(values.get("new-data") ?? sharedData ?? required(values, "new-data")),
    trials: Number(values.get("trials") ?? "15"),
    output: resolve(values.get("output") ?? `benchmark-results/tui-${stamp}.json`),
  };
}

function required(values: ReadonlyMap<string, string>, key: string): string {
  const value = values.get(key);
  if (!value) throw new Error(`--${key} is required`);
  return value;
}

function validateOptions(options: Options): void {
  if (process.platform !== "darwin") throw new Error("the benchmark currently requires macOS");
  if (!Number.isInteger(options.trials) || options.trials < 1) throw new Error("--trials must be a positive integer");
  for (const [label, path] of [
    ["old executable", options.old],
    ["new executable", options.new],
    ["old test data", options.oldData],
    ["new test data", options.newData],
  ]) {
    if (!lstatSync(path, { throwIfNoEntry: false })) throw new Error(`${label} does not exist: ${path}`);
  }
}

function createRelease(label: string, executable: string, testData: string): Omit<ReleaseResult, "interactive" | "cli"> {
  const version = run([executable, "--version"], { cwd: tmpdir() }).stdout.trim();
  return {
    label,
    executable: realpathSync(executable),
    version,
    testData,
    installedBytes: directoryBytes(kegRoot(executable)),
  };
}

function runInteractiveTrial(executable: string, testData: string, workspace: string, id: string): InteractiveMetrics {
  const home = prepareHome(testData, workspace, `home-${id}`);
  const terminalLog = join(workspace, `${id}.terminal.log`);
  const result = run(["/usr/bin/expect", expectScript, executable, home, terminalLog], { cwd: workspace });
  return JSON.parse(result.stdout.trim()) as InteractiveMetrics;
}

function runCliTrial(
  executable: string,
  args: string[],
  testData: string,
  workspace: string,
  id: string,
): CliMetrics {
  const home = prepareHome(testData, workspace, `home-${id}`);
  const timeLog = join(workspace, `${id}.time.log`);
  run(["/usr/bin/time", "-l", "-o", timeLog, "/usr/bin/env", `HOME=${home}`, executable, ...args], { cwd: workspace });
  return { command: args.join(" "), ...parseTimeLog(readFileSync(timeLog, "utf8")) };
}

function prepareHome(testData: string, workspace: string, name: string): string {
  const home = join(workspace, name);
  mkdirSync(home);
  cpSync(testData, join(home, ".saterminal"), { recursive: true, preserveTimestamps: true });
  // Seed the XDG layout too so the same fixtures work across the storage change.
  for (const [directory, files] of [
    [join(home, ".local", "share", "saterminal"), ["sat.db", "sat.db-wal", "sat.db-shm"]],
    [join(home, ".config", "saterminal"), ["preferences.json", "preferences.schema.json"]],
    [join(home, ".cache", "saterminal"), ["cache/question-bank.json"]],
  ] as const) {
    for (const file of files) {
      const source = join(testData, file);
      if (!statSync(source, { throwIfNoEntry: false })) continue;
      mkdirSync(directory, { recursive: true });
      cpSync(source, join(directory, basename(file)), { preserveTimestamps: true });
    }
  }
  return home;
}

function parseTimeLog(content: string): TimeMetrics {
  const duration = content.match(/([\d.]+) real\s+([\d.]+) user\s+([\d.]+) sys/);
  if (!duration) throw new Error(`could not parse time durations:\n${content}`);
  return {
    realMs: Number(duration[1]) * 1000,
    userMs: Number(duration[2]) * 1000,
    systemMs: Number(duration[3]) * 1000,
    maxRssBytes: metric(content, "maximum resident set size"),
    peakFootprintBytes: metric(content, "peak memory footprint"),
    instructions: metric(content, "instructions retired"),
    cycles: metric(content, "cycles elapsed"),
  };
}

function metric(content: string, label: string): number {
  const match = content.match(new RegExp(`^\\s*(\\d+)\\s+${label}$`, "m"));
  if (!match) throw new Error(`could not parse ${label}`);
  return Number(match[1]);
}

function run(command: string[], options: { cwd: string }): { stdout: string; stderr: string } {
  const result = Bun.spawnSync(command, {
    ...options,
    env: { ...Bun.env, XDG_DATA_HOME: "", XDG_CONFIG_HOME: "", XDG_CACHE_HOME: "" },
    stdout: "pipe",
    stderr: "pipe",
  });
  const stdout = result.stdout.toString();
  const stderr = result.stderr.toString();
  if (result.exitCode !== 0) {
    throw new Error(`${command.join(" ")} exited ${result.exitCode}\n${stdout}\n${stderr}`);
  }
  return { stdout, stderr };
}

function kegRoot(executable: string): string {
  const real = realpathSync(executable);
  const segments = real.split("/");
  const cellar = segments.indexOf("Cellar");
  if (cellar < 0 || segments.length <= cellar + 2) return real;
  return segments.slice(0, cellar + 3).join("/");
}

function directoryBytes(path: string): number {
  const stat = statSync(path);
  if (stat.isFile()) return stat.size;
  const result = Bun.spawnSync(["/usr/bin/du", "-sk", path], { stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(`could not measure ${path}: ${result.stderr.toString()}`);
  return Number(result.stdout.toString().trim().split(/\s+/)[0]) * 1024;
}

function hostDetails(): BenchmarkResult["host"] {
  return {
    model: run(["/usr/sbin/sysctl", "-n", "hw.model"], { cwd: tmpdir() }).stdout.trim(),
    macOS: run(["/usr/bin/sw_vers", "-productVersion"], { cwd: tmpdir() }).stdout.trim(),
    architecture: process.arch,
    commit: run(["/usr/bin/git", "rev-parse", "HEAD"], { cwd: new URL("..", import.meta.url).pathname }).stdout.trim(),
  };
}

function renderMarkdown(result: BenchmarkResult): string {
  const rows: Array<[string, keyof InteractiveMetrics, "ms" | "MiB" | "bytes" | "count"]> = [
    ["Startup to home", "startupMs", "ms"],
    ["Home RSS", "homeRssBytes", "MiB"],
    ["Home physical footprint", "homeFootprintBytes", "MiB"],
    ["Idle RSS after 5s", "idleRssBytes", "MiB"],
    ["Practice RSS", "practiceRssBytes", "MiB"],
    ["Practice physical footprint", "practiceFootprintBytes", "MiB"],
    ["Maximum observed RSS", "maxObservedRssBytes", "MiB"],
    ["Peak physical footprint", "peakFootprintBytes", "MiB"],
    ["Navigation burst", "interactionMs", "ms"],
    ["Terminal output", "terminalBytes", "bytes"],
    ["Idle CPU over 5s", "idleCpuMs", "ms"],
    ["Interaction CPU", "interactionCpuMs", "ms"],
  ];
  const lines = [
    `# Saterminal ${result.old.version} vs ${result.new.version}`,
    "",
    `Generated ${result.generatedAt} on ${result.host.model}, macOS ${result.host.macOS} (${result.host.architecture}).`,
    `${result.settings.trials} interactive trials per release; ${result.settings.cliTrials} CLI trials per command.`,
    "",
    "## Interactive",
    "",
    "| Metric | 0.6.8 median | 0.6.9 median | Delta | 0.6.8 p95 | 0.6.9 p95 |",
    "| --- | ---: | ---: | ---: | ---: | ---: |",
  ];
  for (const [label, key, unit] of rows) {
    const before = summarize(result.old.interactive.map((trial) => trial[key] as number));
    const after = summarize(result.new.interactive.map((trial) => trial[key] as number));
    lines.push(`| ${label} | ${format(before.median, unit)} | ${format(after.median, unit)} | ${delta(before.median, after.median)} | ${format(before.p95, unit)} | ${format(after.p95, unit)} |`);
  }

  lines.push("", "## Noninteractive", "", "| Command | Metric | 0.6.8 median | 0.6.9 median | Delta |", "| --- | --- | ---: | ---: | ---: |");
  for (const command of ["--version", "--help", "stats --json"]) {
    for (const [label, key, unit] of [
      ["Wall time", "realMs", "ms"],
      ["Peak RSS", "maxRssBytes", "MiB"],
      ["Peak footprint", "peakFootprintBytes", "MiB"],
    ] as const) {
      const before = summarize(result.old.cli.filter((trial) => trial.command === command).map((trial) => trial[key]));
      const after = summarize(result.new.cli.filter((trial) => trial.command === command).map((trial) => trial[key]));
      lines.push(`| \`${command}\` | ${label} | ${format(before.median, unit)} | ${format(after.median, unit)} | ${delta(before.median, after.median)} |`);
    }
  }
  lines.push(
    "",
    "## Installed size",
    "",
    `- 0.6.8 Homebrew keg: ${format(result.old.installedBytes, "MiB")}`,
    `- 0.6.9 Homebrew keg: ${format(result.new.installedBytes, "MiB")} (${delta(result.old.installedBytes, result.new.installedBytes)})`,
    "",
  );
  return `${lines.join("\n")}\n`;
}

function format(value: number, unit: "ms" | "MiB" | "bytes" | "count"): string {
  if (unit === "MiB") return `${(value / 1024 / 1024).toFixed(2)} MiB`;
  if (unit === "ms") return `${value.toFixed(1)} ms`;
  return Math.round(value).toLocaleString("en-US");
}

function delta(before: number, after: number): string {
  const difference = ((after - before) / before) * 100;
  return `${difference >= 0 ? "+" : ""}${difference.toFixed(1)}%`;
}

if (import.meta.main) {
  await main();
}

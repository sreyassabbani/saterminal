import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directories: string[] = [];
afterEach(() => { while (directories.length) rmSync(directories.pop()!, { recursive: true, force: true }); });

async function run(...args: string[]): Promise<{ code: number; stdout: string; stderr: string; home: string }> {
  return runWithEnvironment({}, ...args);
}

async function runWithEnvironment(
  env: Record<string, string>,
  ...args: string[]
): Promise<{ code: number; stdout: string; stderr: string; home: string }> {
  const home = mkdtempSync(join(tmpdir(), "saterminal-home-"));
  directories.push(home);
  const process = Bun.spawn([processExecPath(), "run", "src/cli/index.ts", ...args], {
    cwd: new URL("..", import.meta.url).pathname,
    env: {
      ...Bun.env,
      ...env,
      HOME: home,
      USERPROFILE: home,
      NO_COLOR: "1",
      BUN_RUNTIME_TRANSPILER_CACHE_PATH: "0",
      XDG_DATA_HOME: env.XDG_DATA_HOME ?? "",
      XDG_CONFIG_HOME: env.XDG_CONFIG_HOME ?? "",
      XDG_CACHE_HOME: env.XDG_CACHE_HOME ?? "",
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [code, stdout, stderr] = await Promise.all([
    process.exited,
    new Response(process.stdout).text(),
    new Response(process.stderr).text(),
  ]);
  return { code, stdout, stderr, home };
}

describe("cli", () => {
  test("offers discoverable practice and reporting commands", async () => {
    const result = await run("--help");
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("review");
    expect(result.stdout).toContain("weak");
    expect(result.stdout).toContain("stats");
    expect(result.stdout).toContain("show");
    expect(result.stdout).toContain("config");
  });

  test("shows a question by ID", async () => {
    const result = await run("show", "03c9f327");

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Question 03c9f327");
    expect(result.stdout).toContain("Which choice best states the main purpose of the text?");
    expect(result.stdout).toContain("Correct answer: A");
    expect(result.stdout).toContain("Explanation");
    expect(await Bun.file(join(result.home, ".cache", "saterminal", "question-bank.json")).exists()).toBe(true);
  });

  test("shows an added question by ID", async () => {
    const result = await run("show", "c6d7dc78");

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain("Question c6d7dc78");
    expect(result.stdout).toContain("Manzoor's study most likely intended to answer");
    expect(result.stdout).toContain("Correct answer: B");
  });

  test("reports an unknown question ID", async () => {
    const result = await run("show", "not-a-question");

    expect(result.code).toBe(1);
    expect(result.stdout.trim()).toBe("");
    expect(result.stderr).toContain("question not-a-question was not found");
  });

  test("updates review and result-detail preferences through the nested config command", async () => {
    const result = await run("config", "set", "--minimum-days", "14", "--minimum-answers-after", "250", "--result-detail", "detailed");
    const directory = join(result.home, ".config", "saterminal");
    const saved = await Bun.file(join(directory, "preferences.json")).json();

    expect(result.code).toBe(0);
    expect(result.stdout).toContain("14 days · 250 later answers");
    expect(result.stdout).toContain("result detail: detailed");
    expect(saved).toEqual({
      $schema: "./preferences.schema.json",
      review: { minimumDays: 14, minimumAnswersAfter: 250 },
      display: { resultDetail: "detailed" },
    });
    expect(await Bun.file(join(directory, "preferences.schema.json")).exists()).toBe(true);
  });

  test("emits clean machine-readable reports", async () => {
    const result = await run("stats", "--json");
    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    expect(JSON.parse(result.stdout)).toMatchObject({ answered: 0, accuracy: 0, activity: { totalAnswers: 0 } });
    expect(await Bun.file(join(result.home, ".local", "share", "saterminal", "sat.db")).exists()).toBe(true);
  });

  test("uses absolute XDG overrides and ignores relative ones", async () => {
    const root = mkdtempSync(join(tmpdir(), "saterminal-xdg-"));
    directories.push(root);
    const env = {
      XDG_DATA_HOME: join(root, "data"),
      XDG_CONFIG_HOME: "relative",
      XDG_CACHE_HOME: join(root, "cache"),
    };
    const stats = await runWithEnvironment(env, "stats", "--json");
    const config = await runWithEnvironment(env, "config", "reset");
    const show = await runWithEnvironment(env, "show", "03c9f327");

    expect([stats.code, config.code, show.code]).toEqual([0, 0, 0]);
    expect(await Bun.file(join(env.XDG_DATA_HOME, "saterminal", "sat.db")).exists()).toBe(true);
    expect(await Bun.file(join(config.home, ".config", "saterminal", "preferences.json")).exists()).toBe(true);
    expect(await Bun.file(join(env.XDG_CACHE_HOME, "saterminal", "question-bank.json")).exists()).toBe(true);
  });
});

function processExecPath(): string {
  return process.execPath;
}

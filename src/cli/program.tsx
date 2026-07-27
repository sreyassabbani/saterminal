import { Command } from "commander";
import { z } from "zod";
import packageJson from "../../package.json" with { type: "json" };
import { executeCommand } from "@/cli/command-output.ts";
import { resetConfig } from "@/cli/commands/config/reset.ts";
import { setConfig, options as setConfigOptions } from "@/cli/commands/config/set.ts";
import { showConfig } from "@/cli/commands/config/index.ts";
import { showFocus } from "@/cli/commands/focus.ts";
import { showHistory, options as historyOptions } from "@/cli/commands/history.ts";
import { showQuestion, args as showArgs } from "@/cli/commands/show.ts";
import { showStats } from "@/cli/commands/stats.ts";
import { showWeaknesses } from "@/cli/commands/weak.ts";
import { reportOptions } from "@/cli/report-options.ts";

export async function runCli(argv = process.argv): Promise<void> {
  const program = new Command()
    .name("sat")
    .description("Local-first SAT practice in your terminal")
    .version(packageJson.version, "-v, --version", "Show version number")
    .helpOption("-h, --help", "Show help")
    .action(() => launchTui("practice"));

  const review = program.command("review").description("Practice eligible missed and corrected questions");
  review.action(() => launchTui("review"));

  const weak = addReportOptions(program.command("weak").description("Rank skills that need the most work"));
  weak.action(() => executeCommand(() => showWeaknesses(parseOptions(reportOptions, weak.opts()))));

  const stats = addReportOptions(program.command("stats").description("Show progress, streak, and recent activity"));
  stats.action(() => executeCommand(() => showStats(parseOptions(reportOptions, stats.opts()))));

  const focus = addReportOptions(program.command("focus").description("Show the current question focus"));
  focus.action(() => executeCommand(() => showFocus(parseOptions(reportOptions, focus.opts()))));

  const history = addReportOptions(program.command("history").description("Show answered questions"));
  history
    .option("--wrong", "Show currently missed questions", false)
    .option("--corrected", "Show corrected questions", false)
    .option("--limit <count>", "Limit rows", Number.parseFloat)
    .option("--since <when>", "Show rows since an ISO date, 7d, or 2w");
  history.action(() => executeCommand(() => showHistory(parseOptions(historyOptions, history.opts()))));

  const show = program.command("show <id>").description("Inspect a question by ID");
  show.action((id: string) => executeCommand(() => showQuestion(...parseArguments(showArgs, [id]))));

  const config = program.command("config").description("Show local preferences");
  config.action(() => executeCommand(showConfig));

  const set = config.command("set").description("Update local preferences");
  set
    .option("--minimum-days <days>", "Days before a question can be reviewed", Number.parseFloat)
    .option("--minimum-answers-after <count>", "Later answers required before review", Number.parseFloat)
    .option("--result-detail <level>", "Set answer-result detail");
  set.action(() => executeCommand(() => setConfig(parseOptions(setConfigOptions, set.opts()))));

  const reset = config.command("reset").description("Restore default preferences");
  reset.action(() => executeCommand(resetConfig));

  await program.parseAsync(argv);
}

function addReportOptions(command: Command): Command {
  return command
    .option("--plain", "Use a compact plain-text layout", false)
    .option("--json", "Output machine-readable JSON", false)
    .option("--no-color", "Disable ANSI color");
}

function parseOptions<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new Error(result.error.issues[0]?.message ?? "Invalid command options");
}

function parseArguments<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new Error(result.error.issues[0]?.message ?? "Invalid command arguments");
}

async function launchTui(session: "practice" | "review"): Promise<void> {
  const { runTui } = await import("@/tui/index.tsx");
  await runTui(session);
}

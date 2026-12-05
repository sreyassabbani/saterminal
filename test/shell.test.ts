import { afterEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directories: string[] = [];
afterEach(() => {
  while (directories.length) rmSync(directories.pop()!, { recursive: true, force: true });
});

type ShellFrames = Record<string, string> & { questionId?: string };

async function runScenario(name: string): Promise<{ frames: ShellFrames; home: string }> {
  const home = mkdtempSync(join(tmpdir(), "saterminal-shell-"));
  directories.push(home);
  const child = Bun.spawn([process.execPath, "run", "test/shell-fixture.tsx", name], {
    cwd: new URL("..", import.meta.url).pathname,
    env: {
      ...Bun.env,
      HOME: home,
      USERPROFILE: home,
      BUN_RUNTIME_TRANSPILER_CACHE_PATH: "0",
      XDG_DATA_HOME: "",
      XDG_CONFIG_HOME: "",
      XDG_CACHE_HOME: "",
    },
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  const [code, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  const marker = stdout.split("\n").reverse().find((line) => line.startsWith("RESULT:"));
  if (!marker) throw new Error(`fixture ${name} produced no result (exit ${code})\nstdout:\n${stdout}\nstderr:\n${stderr}`);
  const payload = JSON.parse(marker.slice("RESULT:".length)) as ShellFrames & { error?: string };
  if (code !== 0 || payload.error) throw new Error(`fixture ${name} failed: ${payload.error}\nstderr:\n${stderr}`);
  return { frames: payload, home };
}

describe("study shell", () => {
  test("offers setup before creating local data, then lands on home", async () => {
    const { frames } = await runScenario("setup");

    expect(frames.setup).toContain("Keep your SAT progress locally?");
    expect(frames.home).toContain("saterminal :: home");
    expect(frames.home).toContain("available offline");
  }, 60000);

  test("skips setup when local data already exists", async () => {
    const { frames } = await runScenario("resume");

    expect(frames.home).toContain("saterminal :: home");
    expect(frames.home).not.toContain("Keep your SAT progress locally?");
  }, 60000);

  test("routes an empty review session back to home with the threshold notice", async () => {
    const { frames } = await runScenario("review-empty");

    expect(frames.home).toContain("saterminal :: home");
    expect(frames.home).toContain("No missed questions are ready");
    expect(frames.home).toContain("Review requires 0 days and 0 later answers");
    expect(frames.home).not.toContain("saterminal :: practice");
  }, 60000);

  test("keeps navigation keys out of an active practice question", async () => {
    const { frames } = await runScenario("practice-hotkeys");

    for (const key of ["f", "h", "s", "p"]) {
      const frame = frames[`after-${key}`]!;
      expect(frame).toContain("saterminal :: practice");
      expect(frame).not.toContain("saterminal :: focus");
      expect(frame).not.toContain("saterminal :: history");
      expect(frame).not.toContain("saterminal :: stats");
    }
    expect(frames.homeAfterM).toContain("saterminal :: home");
  }, 60000);

  test("keeps navigation keys off the result screen until dismissed", async () => {
    const { frames } = await runScenario("result-hotkeys");

    for (const key of ["p", "f", "h", "s"]) {
      const frame = frames[`after-${key}`]!;
      expect(frame).toContain("saterminal :: answer");
      expect(frame).not.toContain("saterminal :: practice");
      expect(frame).not.toContain("saterminal :: focus");
      expect(frame).not.toContain("saterminal :: history");
      expect(frame).not.toContain("saterminal :: stats");
    }
    expect(frames.afterNext).toContain("Review queue complete.");
  }, 60000);

  test("answers a review question and returns home when the queue empties", async () => {
    const { frames, home } = await runScenario("answer-flow");

    expect(frames.result).toContain("CORRECTED");
    expect(frames.afterNext).toContain("Review queue complete.");
    expect(frames.afterNext).toContain("saterminal :: home");

    const database = new Database(join(home, ".local", "share", "saterminal", "sat.db"), { readonly: true });
    try {
      const row = database.query("select outcome from attempts where question_id = ?").get(frames.questionId!) as { outcome: string };
      expect(row.outcome).toBe("corrected");
    } finally {
      database.close();
    }
  }, 60000);

  test("shows the error view when preferences cannot be parsed", async () => {
    const { frames } = await runScenario("error");

    expect(frames.errorView).toContain("Something went wrong");
    expect(frames.errorView).toContain("Invalid preferences at");
  }, 60000);
});

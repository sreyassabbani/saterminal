import { errorMessage } from "@/errors.ts";

export async function executeCommand(run: () => string | Promise<string>): Promise<void> {
  try {
    process.stdout.write(`${await run()}\n`);
  } catch (error) {
    process.stderr.write(`sat: ${errorMessage(error)}\n`);
    process.exitCode = 1;
  }
}

export async function executeCommand(run: () => string | Promise<string>): Promise<void> {
  try {
    process.stdout.write(`${await run()}\n`);
  } catch (error) {
    process.stderr.write(`sat: ${message(error)}\n`);
    process.exitCode = 1;
  }
}

function message(value: unknown): string {
  return value instanceof Error ? value.message : String(value);
}

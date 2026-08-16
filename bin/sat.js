#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const platformPackage = resolvePlatformPackage();

if (!platformPackage) {
  console.error(`saterminal does not support ${process.platform}-${process.arch}.`);
  process.exit(1);
}

let executable;
try {
  executable = require.resolve(`${platformPackage}/bin/${process.platform === "win32" ? "sat.exe" : "sat"}`);
} catch {
  console.error(
    `The ${platformPackage} binary package was not installed. ` +
      "Reinstall saterminal without disabling optional dependencies.",
  );
  process.exit(1);
}

const result = spawnSync(executable, process.argv.slice(2), { stdio: "inherit" });
if (result.error) throw result.error;
if (result.signal) process.kill(process.pid, result.signal);
process.exit(result.status ?? 1);

function resolvePlatformPackage() {
  const key = `${process.platform}-${process.arch}`;
  if (key === "darwin-arm64") return "saterminal-darwin-arm64";
  if (key === "darwin-x64") return "saterminal-darwin-x64";
  if (key === "win32-arm64") return "saterminal-windows-arm64";
  if (key === "win32-x64") return "saterminal-windows-x64";
  if (key === "linux-arm64") return `saterminal-linux-arm64${usesMusl() ? "-musl" : ""}`;
  if (key === "linux-x64") return `saterminal-linux-x64${usesMusl() ? "-musl" : ""}`;
  return undefined;
}

function usesMusl() {
  return !process.report?.getReport().header.glibcVersionRuntime;
}

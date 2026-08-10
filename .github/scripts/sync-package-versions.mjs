import { readdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("../../", import.meta.url);
const rootPackagePath = new URL("package.json", root);
const packagesDirectory = new URL("packages/", root);
const rootPackage = await readJson(rootPackagePath);
const packageDirectories = await readdir(packagesDirectory, { withFileTypes: true });

for (const directory of packageDirectories) {
  if (!directory.isDirectory()) continue;

  const packagePath = new URL(`${directory.name}/package.json`, packagesDirectory);
  const platformPackage = await readJson(packagePath);
  platformPackage.version = rootPackage.version;
  rootPackage.optionalDependencies[platformPackage.name] = rootPackage.version;
  await writeJson(packagePath, platformPackage);
}

await writeJson(rootPackagePath, rootPackage);

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

async function writeJson(path, value) {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
}

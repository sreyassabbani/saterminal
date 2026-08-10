import { readFile, writeFile } from "node:fs/promises";

const [formulaPath, version, arm64Sha256, x64Sha256] = process.argv.slice(2);
const sha256Pattern = /^[0-9a-f]{64}$/;

if (!formulaPath || !version || !sha256Pattern.test(arm64Sha256 ?? "") || !sha256Pattern.test(x64Sha256 ?? "")) {
  throw new Error("usage: update-homebrew-formula.mjs <formula> <version> <arm64-sha256> <x64-sha256>");
}

await readFile(formulaPath, "utf8");
await writeFile(
  formulaPath,
  `class Saterminal < Formula
  desc "Local-first SAT practice in the terminal"
  homepage "https://github.com/sreyassabbani/saterminal"
  version "${version}"
  license "MIT"

  on_arm do
    url "https://registry.npmjs.org/saterminal-darwin-arm64/-/saterminal-darwin-arm64-${version}.tgz"
    sha256 "${arm64Sha256}"
  end

  on_intel do
    url "https://registry.npmjs.org/saterminal-darwin-x64/-/saterminal-darwin-x64-${version}.tgz"
    sha256 "${x64Sha256}"
  end

  def install
    bin.install "bin/sat"
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/sat --version")
  end
end
`,
);

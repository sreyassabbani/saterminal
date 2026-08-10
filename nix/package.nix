{ bun2nix, lib }:
bun2nix.mkDerivation {
  packageJson = ../package.json;
  pname = "sat";
  module = "src/cli/index.ts";

  src = lib.fileset.toSource {
    root = ../.;
    fileset = lib.fileset.unions [
      ../bun.lock
      ../data
      ../package.json
      (lib.fileset.fileFilter (file: file.name == "package.json") ../packages)
      ../src
      ../tsconfig.json
    ];
  };

  dontUseBunCheck = true;
  extraBunBuildFlags = [ "--format=esm" ];
  removeBunBuildFlags = [ "--sourcemap" ];

  bunDeps = bun2nix.fetchBunDeps {
    bunNix = ./bun.nix;
  };

  meta.mainProgram = "sat";
}

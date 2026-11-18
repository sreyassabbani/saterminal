{ pkgs, inputs, ... }:
{
  packages = [
    pkgs.gh
    inputs.bun2nix.packages.${pkgs.stdenv.hostPlatform.system}.default
  ];

  languages.javascript = {
    enable = true;
    package = pkgs.nodejs_24;
    bun.enable = true;
  };
}

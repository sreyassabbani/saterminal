# Distribution

## npm

The public `saterminal` package contains a small Node.js dispatcher. Its optional dependencies are standalone Bun executables split by operating system, CPU architecture, and Linux libc. npm's `os`, `cpu`, and `libc` filtering installs only the package that can run on the current machine.

The dispatcher resolves that package and starts its executable with inherited standard streams. It reports a direct installation error when optional dependencies were disabled and an unsupported-platform error when no binary is published for the current machine.

Release packages currently cover:

- macOS ARM64 and baseline x64;
- glibc Linux ARM64 and baseline x64;
- musl Linux ARM64 and x64;
- Windows ARM64 and baseline x64.

Every platform package embeds the application, compressed question bank, OpenTUI renderer, dependencies, and Bun runtime. Bun tree-shakes application modules during bundling, but the embedded runtime is not feature-pruned.

## Homebrew

The tap selects either `saterminal-darwin-arm64` or `saterminal-darwin-x64` from npm and installs its executable directly. The release workflow updates both tarball checksums after publishing, so Homebrew does not depend on Bun.

## Local and Nix builds

- `bun run build` creates the ignored, machine-local `dist/sat` snapshot for testing the current checkout.
- `nix build` creates `result/bin/sat` from the current checkout and locked Bun dependency graph.
- Neither local artifact is copied into an npm release; the release workflow independently compiles every supported target from the tagged source.

## Release ordering

`.github/workflows/publish.yml` verifies source and synchronized versions, builds all platform tarballs, publishes them, and only then publishes the `saterminal` dispatcher. This prevents a newly visible dispatcher version from referring to binary packages that have not been published yet.

New npm packages cannot use trusted publishing until they exist. For the first binary release only, provide a short-lived granular token through the `NPM_TOKEN` repository secret. Once the eight platform packages exist, configure `publish.yml` as each package's trusted GitHub publisher and remove the token.

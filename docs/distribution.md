# Distribution

- The npm and Homebrew installations expose the released `sat` command and continue to run the packaged source with Bun.
- `bun run build` creates the ignored, machine-local `dist/sat` snapshot. It is for testing the current checkout, not release installation.
- `nix build` creates `result/bin/sat` from the current checkout and the locked Bun dependency graph.
- Shipping compiled Bun executables as releases would require per-platform artifacts and dispatch rather than placing the developer's `dist/sat` in the npm package.

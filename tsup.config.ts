// --- Section: Imports ---
import { defineConfig } from "tsup";
// --- End Section ---

// --- Section: Configuration ---
export default defineConfig((options) => ({
  entry: {
    index:    "src/index.ts",
    react:    "src/react.tsx",
    next:     "src/next.tsx",
    handlers: "src/handlers.ts",
  },
  format:          ["esm", "cjs"],
  dts:             true,
  clean:           true,
  sourcemap:       true,
  treeshake:       true,
  splitting:       true,
  minify:          !options.watch,
  target:          "es2020",
  outDir:          "dist",
  keepNames:       true,
  external:        ["react", "react-dom", "next"],
  esbuildOptions(esbuildOptions) {
    esbuildOptions.conditions = ["module"];
    esbuildOptions.banner = {js: '"use client";'};
  },
}));
// --- End Section ---

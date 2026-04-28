// --- Section: Imports ---
import { defineConfig } from "tsup";
// --- End Section ---

// --- Section: Configuration ---
export default defineConfig((options) => [

  // ── Entry 1: Core + Handlers (zero-dependency, no "use client") ──────────
  // These bundles are safe to import in Node.js, Deno, or any vanilla TS/JS
  // context. Adding "use client" here would break server-side usage.
  {
    entry: {
      index:    "src/index.ts",
      handlers: "src/handlers.ts",
    },
    format:    ["esm", "cjs"],
    dts:       true,
    clean:     true,
    sourcemap: true,
    treeshake: true,
    splitting: true,
    minify:    !options.watch,
    target:    "es2020",
    outDir:    "dist",
    keepNames: true,
    external:  ["react", "react-dom", "next"],
    esbuildOptions(esbuildOptions) {
      esbuildOptions.conditions = ["module"];
    },
  },

  // ── Entry 2: React + Next ("use client" banner required) ─────────────────
  // RSC-aware bundlers (Next.js ≥ 13) need this directive so they know these
  // modules opt-in to the Client Component graph.
  {
    entry: {
      react: "src/react.tsx",
      next:  "src/next.tsx",
    },
    format:    ["esm", "cjs"],
    dts:       true,
    sourcemap: true,
    treeshake: true,
    splitting: true,
    minify:    !options.watch,
    target:    "es2020",
    outDir:    "dist",
    keepNames: true,
    external:  ["react", "react-dom", "next"],
    esbuildOptions(esbuildOptions) {
      esbuildOptions.conditions  = ["module"];
      esbuildOptions.banner      = { js: '"use client";' };
    },
  },
]);
// --- End Section ---
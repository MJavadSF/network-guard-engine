import { defineConfig } from "tsup";

const FRAMEWORKS = [
  "react",
  "react-dom",
  "next",
  "vue",
  "svelte",
  "svelte/store",
  "solid-js",
];

export default defineConfig((options) => [
  // ── Entry 1: Core, handlers, and non-React framework adapters ───────────
  // Safe in Node/Deno/vanilla and in any non-RSC bundler. No "use client".
  // Vue/Svelte/Solid adapters live here because the "use client" directive is
  // React/Next-specific and must NOT be emitted for other frameworks.
  {
    entry: {
      index: "src/index.ts",
      handlers: "src/handlers.ts",
      vue: "src/vue.ts",
      svelte: "src/svelte.ts",
      solid: "src/solid.ts",
    },
    format: ["esm", "cjs"],
    dts: true,
    clean: true,
    sourcemap: true,
    treeshake: true,
    splitting: true,
    minify: !options.watch,
    target: "es2020",
    outDir: "dist",
    keepNames: true,
    external: FRAMEWORKS,
    esbuildOptions(o) {
      o.conditions = ["module"];
    },
  },

  // ── Entry 2: React + Next ("use client" banner required) ────────────────
  // Splitting is disabled here: code-splitting would hoist the component code
  // into a shared chunk WITHOUT the "use client" directive, which RSC bundlers
  // (Next.js ≥ 13) would then treat as a Server Component. Keeping each entry
  // self-contained guarantees the directive sits with the code that needs it.
  {
    entry: {
      react: "src/react.tsx",
      next: "src/next.tsx",
    },
    format: ["esm", "cjs"],
    dts: true,
    sourcemap: true,
    treeshake: true,
    splitting: false,
    minify: !options.watch,
    target: "es2020",
    outDir: "dist",
    keepNames: true,
    external: FRAMEWORKS,
    esbuildOptions(o) {
      o.conditions = ["module"];
      // NOTE: the "use client" directive is added in a post-build step
      // (scripts/add-use-client.mjs) because esbuild strips banner-level
      // directives during bundling.
    },
  },
]);

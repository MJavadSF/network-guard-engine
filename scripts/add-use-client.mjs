// Post-build: ensure the React/Next bundles begin with the "use client"
// directive. esbuild strips banner directives during bundling, so we prepend
// it here as the very first bytes of each affected output file.
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const FILES = ["dist/react.js", "dist/react.cjs", "dist/next.js", "dist/next.cjs"];
const DIRECTIVE = '"use client";';

for (const file of FILES) {
  if (!existsSync(file)) continue;
  const src = await readFile(file, "utf8");
  const body = src.replace(/^\s*(["']use (client|strict)["'];?\s*)+/, "");
  const isCjs = file.endsWith(".cjs");
  const prefix = isCjs ? `${DIRECTIVE}'use strict';` : DIRECTIVE;
  await writeFile(file, `${prefix}\n${body}`);
  console.log(`prepended directive -> ${file}`);
}

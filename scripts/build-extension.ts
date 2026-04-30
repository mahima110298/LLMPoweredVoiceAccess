import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const out = join(root, "extension/dist");
mkdirSync(out, { recursive: true });

await build({
  entryPoints: [
    "extension/popup.ts",
    "extension/background.ts",
    "extension/content.ts",
    "extension/permissions.ts",
  ],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome120",
  outdir: out,
  logLevel: "info",
});

for (const f of ["manifest.json", "popup.html", "overlay.css", "permissions.html"]) {
  copyFileSync(join("extension", f), join(out, f));
}

console.log("Built extension to extension/dist");

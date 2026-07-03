import * as esbuild from "esbuild";
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("dist", { recursive: true });

await esbuild.build({
  entryPoints: ["src/content.ts", "src/background.ts", "src/popup.ts"],
  bundle: true,
  outdir: "dist",
  format: "iife",
  target: "chrome120",
  minify: false,
});

for (const file of ["manifest.json", "popup.html", "popup.css"]) {
  cpSync(`src/${file}`, `dist/${file}`);
}
console.log("✓ built to dist/ — load it via chrome://extensions → Load unpacked");

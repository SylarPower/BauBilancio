// Reproducible exports from the vector master, no remote service.
import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
const svg = readFileSync("public/icon.svg", "utf8");
mkdirSync("design/brand", { recursive: true });
copyFileSync("public/icon.svg", "design/brand/bausalvadanaio.svg");
for (const [path, size] of [
  ["public/favicon-32.png", 32],
  ["public/apple-touch-icon.png", 180],
  ["public/icon-192.png", 192],
  ["public/icon-512.png", 512],
  ["design/brand/bausalvadanaio-2048.png", 2048],
]) {
  writeFileSync(
    path,
    new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng(),
  );
}

import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
it("brand master has transparent corners and opaque artwork", () => {
  const svg = readFileSync("public/icon.svg", "utf8");
  expect(svg).toBe(readFileSync("design/brand/bausalvadanaio.svg", "utf8"));
  const image = new Resvg(svg, {
    fitTo: { mode: "width", value: 192 },
  }).render();
  const rgba = image.pixels;
  for (const pixel of [0, 191, 192 * 191, 192 * 192 - 1])
    expect(rgba[pixel * 4 + 3]).toBe(0);
  expect(rgba.some((n, i) => i % 4 === 3 && n === 255)).toBe(true);
});

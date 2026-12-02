import { test, expect } from "@playwright/test";
import { mockCloud, signIn } from "./cloud-helpers";
import { demoBilancio } from "../../src/bilancio";
for (const reduce of [false, true])
  test(`shared vector brand and accessible motion reduce=${reduce}`, async ({
    page,
  }) => {
    await page.emulateMedia({
      reducedMotion: reduce ? "reduce" : "no-preference",
    });
    await page.goto("/");
    const icon = await page.request.get("/icon.svg");
    expect(await icon.text()).toContain("Un cane salvadanaio");
    for (const [name, size] of [
      ["favicon-32.png", 32],
      ["apple-touch-icon.png", 180],
      ["icon-192.png", 192],
      ["icon-512.png", 512],
    ] as const) {
      const response = await page.request.get("/" + name);
      expect(response.ok()).toBe(true);
      const bytes = await response.body();
      expect(bytes.readUInt32BE(16)).toBe(size);
      expect(bytes.readUInt32BE(20)).toBe(size);
    }
    const cloud = await mockCloud(page);
    cloud.remote = demoBilancio();
    await page.getByRole("button", { name: "Accedi o crea account" }).click();
    await signIn(page);
    await page
      .getByRole("button", { name: "Nuovo movimento", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCSS(
      "animation-name",
      reduce ? "none" : "bau-modal-rise",
    );
    await expect(page.locator(".bb-overlay")).toHaveCSS(
      "animation-name",
      reduce ? "none" : "bau-fade-in",
    );
    if (reduce)
      await expect(
        page
          .getByRole("dialog")
          .getByRole("button", { name: "Salva", exact: true }),
      ).toHaveCSS("transition-duration", "0s");
  });

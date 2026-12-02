import { test, expect } from "@playwright/test";
test("release under exact GitHub Pages prefix loads assets, demo, guide and PWA", async ({
  page,
}) => {
  test.skip(
    process.env.BAU_PAGES_SMOKE !== "1",
    "Run against prepare:pages build",
  );
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  await page.goto("/BauBilancio/");
  await page.getByRole("button", { name: "Prova con dati di esempio" }).click();
  await expect(
    page.getByRole("heading", { name: "Il tuo bilancio, in chiaro." }),
  ).toBeVisible();
  const manifest = await page.request.get("/BauBilancio/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  expect((await manifest.json()).name).toBe("bauBilancio");
  await page.evaluate(async () => {
    await document.fonts.ready;
    await navigator.serviceWorker.ready;
  });
  const popup = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Guida e privacy ↗" }).click();
  const guide = await popup;
  await expect(guide).toHaveURL(/\/BauBilancio\/GUIDA.html/);
  await expect(guide.locator("h1")).toBeVisible();
  expect(errors).toEqual([]);
});

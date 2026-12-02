import { test, expect } from "@playwright/test";
test("release under exact GitHub Pages prefix loads assets, login, icons and PWA", async ({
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
  await expect(
    page.getByRole("button", { name: "Prova con dati di esempio" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Accedi o crea account" }).click();
  await expect(
    page.getByRole("heading", { name: "Accedi al tuo bilancio" }),
  ).toBeVisible();
  for (const path of [
    "icon.svg",
    "favicon-32.png",
    "apple-touch-icon.png",
    "icon-192.png",
    "icon-512.png",
  ])
    expect((await page.request.get("/BauBilancio/" + path)).ok()).toBe(true);
  const manifest = await page.request.get("/BauBilancio/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  expect((await manifest.json()).name).toBe("bauBilancio");
  await page.evaluate(async () => {
    await document.fonts.ready;
    await navigator.serviceWorker.ready;
  });
  await page.goto("/BauBilancio/GUIDA.html");
  await expect(page.locator("h1")).toBeVisible();
  expect(errors).toEqual([]);
});

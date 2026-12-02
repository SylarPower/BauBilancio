import { test, expect } from "@playwright/test";
import { mockCloud, signIn } from "./cloud-helpers";
import { emptyBilancio, newAccount } from "../../src/bilancio";
async function start(page: any) {
  await page.clock.install({ time: new Date("2026-03-12T12:00:00Z") });
  await page.goto("/");
  const cloud = await mockCloud(page),
    s = emptyBilancio();
  s.assets = [newAccount("Test", "", "EUR", "", "")];
  s.movements = [
    ["2026-03-10", "-20", "expense"],
    ["2026-03-10", "200", "income"],
    ["2026-02-10", "-10", "expense"],
    ["2026-02-10", "100", "income"],
    ["2026-01-10", "1000", "income"],
  ].map(([date, amount, movementKind], i) => ({
    id: String(i),
    assetId: s.assets[0].id,
    date,
    amount,
    movementKind: movementKind as "expense" | "income",
    currency: "EUR",
    description: "Esempio",
    category: "Alimentari",
  }));
  cloud.remote = s;
  await page.getByRole("button", { name: "Accedi o crea account" }).click();
  await signIn(page);
  return cloud;
}
test("refresh restores verified access, reads latest data, does not rewrite; logout clears tab access", async ({
  page,
}) => {
  const cloud = await start(page),
    writes = cloud.writes;
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Il tuo bilancio, in chiaro." }),
  ).toBeVisible();
  expect(cloud.writes).toBe(writes);
  expect(cloud.reads).toBeGreaterThan(1);
  expect(
    await page.evaluate(() => JSON.stringify({ ...localStorage })),
  ).not.toContain("test-refresh");
  const tab = await page.evaluate(() => JSON.stringify({ ...sessionStorage }));
  expect(tab).not.toContain("Alimentari");
  expect(tab).not.toContain("password");
  await page.getByRole("button", { name: "Profilo e impostazioni" }).click();
  await page.getByRole("button", { name: "Esci", exact: true }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Accedi o crea account" }),
  ).toBeVisible();
});
for (const width of [320, 1440])
  test(`simple monthly overview and arbitrary comparison ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    await start(page);
    await expect(
      page.getByRole("combobox", { name: "Periodo", exact: true }),
    ).toHaveValue("month");
    await expect(page.locator(".movement-summary")).toContainText("200,00");
    await expect(page.locator(".movement-summary")).toContainText("20,00");
    await expect(page.locator(".movement-comparison")).toContainText("100%");
    await page
      .getByRole("combobox", { name: "Periodo", exact: true })
      .selectOption("previous-month");
    await expect(page.locator(".movement-summary")).toContainText("100,00");
    await page
      .getByRole("combobox", { name: "Confronta con", exact: true })
      .selectOption("custom");
    await page.getByLabel("Inizio confronto").fill("2026-01-01");
    await page.getByLabel("Fine confronto").fill("2026-01-31");
    await expect(page.locator(".movement-comparison")).toContainText("1000,00");
    expect(await page.locator("body").innerText()).not.toMatch(
      /firebase|firestore|localstorage|sessionstorage/i,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/simple-${width}.png`,
      fullPage: true,
    });
  });

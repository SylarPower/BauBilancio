import { test, expect } from "@playwright/test";
import { mockCloud, signIn } from "./cloud-helpers";
import { demoBilancio } from "../../src/bilancio";
for (const width of [320, 390, 768, 1440])
  for (const theme of ["light", "amoled"])
    test(`visual refinement ${width} ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 950 });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto("/");
      await page.evaluate((t) => localStorage.setItem("bau-theme", t), theme);
      await page.reload();
      await expect(
        page.getByRole("button", { name: /dati di esempio/ }),
      ).toHaveCount(0);
      await expect(page.locator(".bb-logo")).toBeVisible();
      expect(
        await page
          .locator(".bb-logo")
          .evaluate((el) => (el as HTMLImageElement).naturalWidth),
      ).toBeGreaterThan(0);
      const cloud = await mockCloud(page);
      cloud.remote = demoBilancio();
      await page.getByRole("button", { name: "Accedi o crea account" }).click();
      await signIn(page);
      if (await page.locator(".balance-controls").count())
        await page.locator(".balance-controls > summary").click();
      const filter = page.locator(".movement-filter-panel");
      await expect(filter).not.toHaveAttribute("open", "");
      await expect(page.getByLabel("Cerca", { exact: true })).not.toBeVisible();
      await filter.locator("summary").click();
      await page.getByLabel("Cerca", { exact: true }).fill("test inesistente");
      await expect(filter.locator("summary")).toContainText("1 attivi");
      await filter.locator("summary").click();
      await expect(filter.locator("summary")).toContainText("1 attivi");
      await filter.locator("summary").click();
      await page.getByRole("button", { name: "Azzera filtri" }).click();
      await expect(filter.locator("summary")).toContainText("Nessuno attivo");
      await page
        .getByRole("navigation")
        .getByRole("button", { name: "Movimenti", exact: true })
        .click();
      await expect(page.locator(".movement-filter-panel")).not.toHaveAttribute(
        "open",
        "",
      );
      await expect(
        page.getByRole("button", { name: "Modifica movimento" }).first(),
      ).toBeVisible();
      expect(
        await page
          .locator(".movement-edit")
          .first()
          .evaluate((el) => {
            const b = el.getBoundingClientRect();
            return (
              b.width === 44 && b.height === 44 && el.textContent?.trim() === ""
            );
          }),
      ).toBe(true);
      const overlap = await page
        .locator(".movement-row")
        .first()
        .evaluate((el) => {
          const children = [...el.children];
          return children.some((a, i) =>
            children.slice(i + 1).some((b) => {
              const x = a.getBoundingClientRect(),
                y = b.getBoundingClientRect();
              return (
                Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 &&
                Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1
              );
            }),
          );
        });
      expect(overlap).toBe(false);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({
        path: `test-results/design-${width}-${theme}.png`,
        fullPage: true,
      });
      await page
        .getByRole("button", { name: "Modifica movimento" })
        .first()
        .click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(errors).toEqual([]);
    });

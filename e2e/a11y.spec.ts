import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await expect(page).toHaveURL("/");
}

/** Audit d'accessibilité automatisé (WCAG 2 A/AA) : aucune violation sérieuse ou critique. */
async function audit(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const report = bad.map((v) => `${label} · ${v.id} (${v.impact}) : ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(report, report.join("\n")).toEqual([]);
}

const PAGES = [
  "/", "/wardrobe", "/wardrobe/new", "/discover", "/discover/style", "/discover/colors", "/discover/inspirations", "/shopping", "/shopping/evaluate",
  "/shopping/wishlist", "/outfits/journal", "/outfits/compose", "/couple", "/profile",
];

test("accessibilité : écran de connexion", async ({ page }) => {
  await page.goto("/login");
  await audit(page, "/login");
});

test("accessibilité : écrans principaux", async ({ page }) => {
  await login(page, "Alex");
  for (const path of PAGES) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await audit(page, path);
  }
});

test("accessibilité : fiche pièce et questionnaire", async ({ page }) => {
  await login(page, "Alex");
  await page.goto("/wardrobe");
  await page.getByTestId("garment-tile").first().click();
  await page.waitForLoadState("networkidle");
  await audit(page, "fiche pièce");
  await page.goto("/discover/style/questionnaire?restart=1");
  await audit(page, "questionnaire");
  await page.goto("/discover/colors/analysis?restart=1");
  await audit(page, "analyse colorimétrie");
});

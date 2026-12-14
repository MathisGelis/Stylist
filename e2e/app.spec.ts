import sharp from "sharp";
import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, name: string) {
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await expect(page).toHaveURL("/");
}

test("redirige vers la connexion sans session", async ({ page }) => {
  await page.goto("/wardrobe");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Qui es-tu ?" })).toBeVisible();
});

test("les photos exigent une session", async ({ request }) => {
  const res = await request.get("/api/images/thumb/123e4567-e89b-42d3-a456-426614174000.webp");
  expect(res.status()).toBe(401);
});

test("dressing : filtrer, ouvrir, corriger et confirmer une pièce", async ({ page }) => {
  await login(page, "Alex");
  await page.goto("/wardrobe");
  await expect(page.getByRole("heading", { name: "Dressing", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Haut" })).toBeVisible();

  await page.getByRole("link", { name: "À vérifier", exact: true }).click();
  await expect(page).toHaveURL(/review=1/);
  await page.getByTestId("garment-tile").first().click();

  await expect(page.getByText("À vérifier").first()).toBeVisible();
  await page.getByRole("radio", { name: "Soigné" }).click();
  await page.getByRole("button", { name: "Tout est correct" }).click();
  await expect(page.getByRole("button", { name: "Tout est correct" })).toHaveCount(0);
});

test("ajout d'une photo : analyse en arrière-plan puis fiche à vérifier", async ({ page }) => {
  await login(page, "Alex");
  await page.goto("/wardrobe/new");
  const buffer = await sharp({ create: { width: 500, height: 600, channels: 3, background: "#F4F4F4" } })
    .composite([{ input: { create: { width: 260, height: 340, channels: 3, background: "#1F2A44" } }, left: 120, top: 120 }])
    .jpeg()
    .toBuffer();
  await page.locator('input[type="file"][multiple]').setInputFiles({ name: "pull.jpg", mimeType: "image/jpeg", buffer });
  await page.getByRole("button", { name: /Ajouter 1 pièce/ }).click();
  await expect(page).toHaveURL(/\/wardrobe$/);
  // L'analyse (IA factice) termine en quelques secondes ; la page se rafraîchit seule.
  await expect(page.getByText("Analyse…")).toHaveCount(0, { timeout: 30_000 });
});

test("questionnaire : réponses enregistrées et reprise", async ({ page }) => {
  await login(page, "Camille");
  await page.goto("/discover/style/questionnaire?restart=1");
  await expect(page.getByRole("heading", { name: "Trois mots pour ton style" })).toBeVisible();
  await page.getByRole("button", { name: "Minimaliste" }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Ajusté" }).click();
  await expect(page.getByRole("heading", { name: "Pour le bas, tu préfères…" })).toBeVisible();
  // Reprise : on revient là où l'on s'était arrêté.
  await page.goto("/discover/style/questionnaire");
  await expect(page.getByRole("heading", { name: "Pour le bas, tu préfères…" })).toBeVisible();
});

test("isolation : l'autre profil voit le dressing en lecture seule, jamais les inspirations", async ({ page, browser }) => {
  await login(page, "Alex");
  await page.goto("/wardrobe");
  const href = await page.getByTestId("garment-tile").first().getAttribute("href");
  expect(href).toBeTruthy();

  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  await login(other, "Camille");
  await other.goto(href!);
  await expect(other.getByText(/lecture seule|tu peux la porter/)).toBeVisible();
  await expect(other.getByRole("button", { name: "Tout est correct" })).toHaveCount(0);
  await expect(other.getByRole("button", { name: "Archiver" })).toHaveCount(0);

  await other.goto("/discover/inspirations");
  await expect(other.getByText("Rassemble ici les silhouettes")).toBeVisible();
  await ctx.close();
});

test("accueil : trois tenues expliquées, j'aime, remplacer une pièce, porter puis annuler", async ({ page }) => {
  await login(page, "Alex");
  await expect(page.getByText(/Proposition 1 sur \d/)).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
  const explanation = page.locator("article p").first();
  await expect(explanation).not.toBeEmpty();

  // J'aime puis retrait
  await page.getByRole("button", { name: "J'aime" }).click();
  await expect(page.getByRole("button", { name: "J'aime" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "J'aime" }).click();
  await expect(page.getByRole("button", { name: "J'aime" })).toHaveAttribute("aria-pressed", "false");

  // Remplacer la pièce principale : une alternative est proposée avec sa raison
  await page.getByRole("button", { name: /^Remplacer :/ }).first().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { name: /Remplacer/ })).toBeVisible();
  await expect(sheet.locator("button").nth(1)).toBeVisible({ timeout: 10_000 });
  await sheet.locator("li button").first().click();
  await expect(page.getByText("Pièce remplacée.")).toBeVisible();

  // Porter, puis annuler
  await page.getByRole("button", { name: "Je la porte" }).click();
  await expect(page.getByText("Portée", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Annuler" }).first().click();
  await expect(page.getByRole("button", { name: "Je la porte" })).toBeVisible();
});

test("journal : une tenue portée apparaît, puis disparaît quand on annule", async ({ page }) => {
  await login(page, "Alex");
  await page.getByRole("button", { name: "Je la porte" }).click();
  await expect(page.getByText("Portée", { exact: true })).toBeVisible();
  await page.goto("/outfits/journal");
  await expect(page.getByTestId("journal-entry").first()).toBeVisible();
  await page.getByTestId("journal-entry").first().click();
  await page.getByRole("button", { name: "Annuler" }).first().click();
  await page.goto("/outfits/journal");
  await expect(page.getByText("Ton journal se remplira au fil des jours.")).toBeVisible();
});

test("composer : l'analyse se met à jour et la tenue s'enregistre", async ({ page }) => {
  await login(page, "Alex");
  await page.goto("/outfits/compose");
  const pick = (title: string) => page.locator("section", { has: page.getByRole("heading", { name: title, level: 2 }) }).locator("li button").first();
  await pick("Haut").click();
  await expect(page.getByRole("button", { name: "Enregistrer cette tenue" })).toBeDisabled();
  await pick("Bas").click();
  await pick("Chaussures").click();
  await expect(page.getByText(/silhouette|palette|niveau d'habillé|base neutre|esprit/).first()).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Enregistrer cette tenue" }).click();
  await expect(page).toHaveURL(/\/outfits\/[a-z0-9]+$/);
});

test("isolation : une tenue d'Alex est introuvable pour Camille", async ({ page, browser }) => {
  await login(page, "Alex");
  await expect(page.getByText(/Proposition 1 sur \d/)).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Enregistrée" })).toBeVisible();
  await page.goto("/outfits/journal?f=saved");
  const href = await page.getByTestId("journal-entry").first().getAttribute("href");
  expect(href).toBeTruthy();

  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  await login(other, "Camille");
  await other.goto(href!);
  await expect(other.getByRole("heading", { name: "Cette page est introuvable." })).toBeVisible();
  await other.goto("/outfits/journal?f=saved");
  await expect(other.locator(`a[href="${href}"]`)).toHaveCount(0);
  await ctx.close();
});

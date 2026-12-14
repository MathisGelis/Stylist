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
  await page.getByRole("button", { name: /remplacer$/ }).first().click();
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

// ───────────────────────────── Lot 3 ─────────────────────────────
test("mon style : portrait, ce que j'ai appris, « pas vraiment » écarte puis rétablit", async ({ page }) => {
  await login(page, "Alex");
  await expect(page.getByText(/Proposition 1 sur \d/)).toBeVisible();
  const like = page.getByRole("button", { name: "J'aime" });
  if ((await like.getAttribute("aria-pressed")) !== "true") await like.click();
  await expect(like).toHaveAttribute("aria-pressed", "true");

  await page.goto("/discover/style");
  await expect(page.getByText(/Ton style tire vers le/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ce que j'ai appris récemment" })).toBeVisible();
  const reject = page.getByRole("button", { name: "Pas vraiment" }).first();
  await expect(reject).toBeVisible();
  await reject.click();
  await expect(page.getByText(/Éléments écartés \(\d+\)/)).toBeVisible();
  await page.getByText(/Éléments écartés/).click();
  await page.getByRole("button", { name: "Rétablir" }).first().click();
  await expect(page.getByRole("button", { name: "Pas vraiment" }).first()).toBeVisible();
});

test("couleurs : résultat indicatif avec confiance et limites, deux palettes distinctes", async ({ page }) => {
  await login(page, "Alex");
  await page.goto("/discover/colors");
  await expect(page.getByRole("heading", { name: "Hiver froid" })).toBeVisible();
  await expect(page.getByText(/Confiance : moyenne/)).toBeVisible();
  await expect(page.getByText(/pas un verdict/)).toBeVisible();
  await expect(page.getByText("Ce qui te flatte", { exact: true })).toBeVisible();
  await expect(page.getByText("Ce que tu aimes", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tes alliées" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Loin du visage" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "À explorer" })).toBeVisible();
});

test("couleurs : analyse par questionnaire puis choix manuel, strictement personnels", async ({ page, browser }) => {
  await login(page, "Camille");
  await page.goto("/discover/colors/analysis?restart=1");
  for (let i = 0; i < 7; i++) {
    await expect(page.getByText(`Question ${i + 1} sur 7`)).toBeVisible();
    await page.locator("main button").filter({ hasText: /./ }).nth(0).click();
  }
  await expect(page.getByRole("heading", { name: "Affiner avec une photo" })).toBeVisible();
  await page.getByRole("button", { name: /Passer, voir mon résultat/ }).click();
  await expect(page).toHaveURL(/\/discover\/colors$/);
  await expect(page.getByText(/Confiance : (faible|moyenne)/)).toBeVisible();

  await page.getByRole("button", { name: "Choisir moi-même" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Printemps clair/ }).click();
  await expect(page.getByRole("heading", { name: "Printemps clair" })).toBeVisible();
  await expect(page.getByText(/Confiance : choisie par toi/)).toBeVisible();

  // Alex garde sa propre colorimétrie.
  const ctx = await browser.newContext();
  const alex = await ctx.newPage();
  await login(alex, "Alex");
  await alex.goto("/discover/colors");
  await expect(alex.getByRole("heading", { name: "Hiver froid" })).toBeVisible();
  await ctx.close();
});

test("shopping : évaluer par description, envie, achat, pièce à vérifier sans photo", async ({ page, browser }) => {
  await login(page, "Alex");
  await page.goto("/shopping");
  await expect(page.getByRole("heading", { name: "À considérer" })).toBeVisible();

  await page.goto("/shopping/evaluate");
  await page.getByLabel("Catégorie").selectOption("shoes");
  await page.getByLabel("Type").selectOption("loafers");
  await page.getByRole("button", { name: "Marron", exact: true }).click();
  await page.getByRole("radio", { name: "Soigné" }).click();
  await page.getByRole("button", { name: "Évaluer" }).click();

  await expect(page).toHaveURL(/\/shopping\/wishlist\/[a-z0-9]+$/);
  await expect(page.getByRole("heading", { name: "Mocassins · Marron" })).toBeVisible();
  await expect(page.getByText(/sur 100/).first()).toBeVisible();
  await expect(page.getByText(/Ajouterait \d+ tenue|ne donnerait pas de nouvelle tenue/)).toBeVisible();
  const url = page.url();

  await page.getByRole("button", { name: "Ajouter à mes envies" }).click();
  await page.goto("/shopping/wishlist");
  await expect(page.getByRole("heading", { name: "Envies", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Mocassins · Marron/ }).first()).toBeVisible();

  // Camille ne voit pas cette envie.
  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  await login(other, "Camille");
  await other.goto(url);
  await expect(other.getByRole("heading", { name: "Cette page est introuvable." })).toBeVisible();
  await ctx.close();

  await page.goto(url);
  await page.getByRole("button", { name: "Je l'ai achetée" }).click();
  await expect(page).toHaveURL(/\/wardrobe\/[a-z0-9]+$/);
  await expect(page.getByText("À vérifier").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Ajouter une photo" })).toBeVisible();
});

test("inspiration : étiquettes corrigeables", async ({ page }) => {
  await login(page, "Alex");
  await page.goto("/discover/inspirations");
  const buffer = await sharp({ create: { width: 300, height: 400, channels: 3, background: "#C9AE8A" } }).jpeg().toBuffer();
  await page.getByRole("button", { name: "Ajouter une inspiration" }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: "look.jpg", mimeType: "image/jpeg", buffer });
  await expect(page.getByText(/1 image ajoutée/)).toBeVisible();
  await page.locator('a[href^="/discover/inspirations/"]').first().click();
  await expect(page.getByRole("heading", { name: "Corriger ce que j'ai vu" })).toBeVisible({ timeout: 30_000 });
  const remove = page.getByRole("button", { name: /^Retirer / }).first();
  await expect(remove).toBeVisible();
  const before = await page.getByRole("button", { name: /^Retirer / }).count();
  await remove.click();
  await expect(page.getByRole("button", { name: /^Retirer / })).toHaveCount(before - 1);
});

// ───────────────────────────── Lot 4 ─────────────────────────────
test("tenue à deux : duo expliqué, avis sur le duo, l'autre le retrouve depuis son profil", async ({ page, browser }) => {
  await login(page, "Alex");
  await page.goto("/couple");
  await expect(page.getByRole("heading", { name: "Tenue à deux", level: 1 })).toBeVisible();
  await expect(page.getByText(/Duo 1 sur \d/)).toBeVisible();
  await expect(page.locator("article header p.font-serif")).not.toBeEmpty();
  await expect(page.getByRole("region", { name: "Ta tenue" })).toBeVisible();
  const partner = page.getByRole("region", { name: /Tenue de Camille/ });
  await expect(partner).toBeVisible();
  // La tenue de l'autre est en lecture seule : aucune action sur elle.
  await expect(partner.getByRole("button", { name: "Je la porte" })).toHaveCount(0);
  await expect(partner.getByRole("button", { name: /remplacer/ })).toHaveCount(0);

  const like = page.getByRole("button", { name: "J'aime ce duo" });
  if ((await like.getAttribute("aria-pressed")) !== "true") await like.click();
  await expect(like).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /Enregistrer le duo|Duo enregistré/ }).first().click();

  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  await login(other, "Camille");
  const banner = other.getByRole("link", { name: /Alex t'a proposé/ });
  await expect(banner).toBeVisible();
  await banner.click();
  await expect(other.getByRole("region", { name: "Ta tenue" })).toBeVisible();
  await expect(other.getByRole("region", { name: /Tenue de Alex/ })).toBeVisible();
  // Son propre avis sur le duo est indépendant de celui d'Alex.
  await expect(other.getByRole("button", { name: "J'aime ce duo" })).toHaveAttribute("aria-pressed", "false");
  await ctx.close();
});

test("« ce qui marche pour toi » et raccourcis clavier", async ({ page }) => {
  await login(page, "Alex");
  await page.goto("/discover/style");
  await expect(page.getByRole("heading", { name: "Ce qui marche pour toi" })).toBeVisible();
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("g");
  await page.keyboard.press("w");
  await expect(page).toHaveURL(/\/wardrobe$/);
  await expect(page.getByRole("textbox", { name: "Rechercher" })).toBeVisible();
  await page.keyboard.press("/");
  await expect(page.getByRole("textbox", { name: "Rechercher" })).toBeFocused();
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Raccourcis clavier" })).toBeVisible();
});

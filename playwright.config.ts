import { defineConfig, devices } from "@playwright/test";

const E2E_ENV = {
  DATABASE_URL: "file:./data/e2e.db",
  DATA_DIR: "./data/e2e",
  AI_PROVIDER: "mock",
  SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-00",
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "off",
    // Navigateur préinstallé quand Playwright ne peut pas télécharger le sien (ex. environnement distant).
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM, args: ["--no-sandbox"] } : {},
  },
  projects: [
    { name: "mobile", use: { ...devices["iPhone 13"], browserName: "chromium" } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    // Base de test isolée : migrations + données de démonstration (IA factice), puis build et démarrage.
    command:
      "rm -rf data/e2e.db* data/e2e && npx prisma migrate deploy && npx tsx --conditions=react-server prisma/seed.ts && npx next build && NODE_ENV=production npx next start -H 127.0.0.1 -p 3100",
    url: "http://127.0.0.1:3100/login",
    reuseExistingServer: false,
    timeout: 400_000,
    env: E2E_ENV,
  },
});

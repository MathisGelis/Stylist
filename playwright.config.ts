import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:3100", trace: "off" },
  projects: [
    { name: "mobile", use: { ...devices["iPhone 13"], browserName: "chromium" } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: "npm run build && npx next start -H 127.0.0.1 -p 3100",
    url: "http://127.0.0.1:3100/login",
    reuseExistingServer: true,
    timeout: 300_000,
    env: { DATABASE_URL: "file:./data/e2e.db", DATA_DIR: "./data/e2e", AI_PROVIDER: "mock", SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-00" },
  },
});

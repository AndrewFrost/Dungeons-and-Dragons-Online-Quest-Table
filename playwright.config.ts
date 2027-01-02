import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "Tests/e2e",
  timeout: 30000,
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:4173",
    headless: true,
    viewport: { width: 1440, height: 900 }
  },
  webServer: {
    command: "npx vite --port 4173 --strictPort",
    port: 4173,
    reuseExistingServer: true,
    timeout: 30000
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" }
    }
  ]
});

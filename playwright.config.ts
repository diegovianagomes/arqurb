import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  use: { baseURL: process.env.BASE_URL ?? "http://localhost:3000", locale: "pt-BR" },
  webServer: {
    command: "npm run dev",
    url: `${process.env.BASE_URL ?? "http://localhost:3000"}/login`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});

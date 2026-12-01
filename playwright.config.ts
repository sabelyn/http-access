import { defineConfig, devices } from "@playwright/test";

const port = 4792;

export default defineConfig({
  testDir: "tests/ui",
  forbidOnly: !!process.env.CI,
  reporter: "line",
  use: { baseURL: `http://localhost:${port}`, headless: true },
  projects: [
    { name: "firefox", use: devices["Desktop Firefox"] },
    { name: "chromium", use: devices["Desktop Chrome"] },
  ],
  webServer: {
    command: `node dist/server/index.js --port ${port} --no-open`,
    url: `http://localhost:${port}`,
  },
});

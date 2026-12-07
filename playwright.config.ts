import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 35000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3100",
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
    trace: "retain-on-failure",
  },
  projects: process.env.CI
    ? [
        {
          name: "chromium",
          use: {
            browserName: "chromium",
            // Hosted Linux runners render WebGL in software.
            launchOptions: { args: ["--enable-unsafe-swiftshader"] },
          },
        },
      ]
    : [
        { name: "chrome", use: { channel: "chrome" } },
        { name: "webkit", use: { browserName: "webkit" } },
      ],
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  },
});

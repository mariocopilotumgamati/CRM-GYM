import { defineConfig } from "@playwright/test";

// Los snapshots ARIA de fallos pueden incluir valores de formularios de acceso.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = "1";

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "test-results/browser",
  timeout: 30_000,
  workers: 1,
  fullyParallel: false,
  reporter: "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    browserName: "chromium",
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "msedge",
    viewport: { width: 1440, height: 1000 },
    // Login credentials must never be captured in traces, videos or failure artifacts.
    trace: "off",
    video: "off",
    screenshot: "off",
  },
});

// End-to-end tests against your real Supabase project.
// Run: npm run test:e2e   (see e2e/README.md first)
//
// Playwright starts three servers on test-only ports, so your normal
// localhost:3000 / :8000 setup is left alone:
//   :9100  stand-in AI (skipped when E2E_REAL_AI=1)
//   :8100  FastAPI backend, with your repo .env
//   :3100  Next.js dev server
import fs from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import {
  API_URL, PORTS, PROXY_SECRET, REAL_AI, ROOT_DIR, ROOT_ENV_FILE, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, WEB_URL, setting,
} from "./e2e/config";

const uvicorn = setting("E2E_UVICORN") || path.join(ROOT_DIR, "backend", ".venv", "bin", "uvicorn");
const python = setting("E2E_PYTHON") || "python3";
const chromePath = setting("E2E_CHROME_PATH");
const envFile = fs.existsSync(ROOT_ENV_FILE) ? ` --env-file ${JSON.stringify(ROOT_ENV_FILE)}` : "";

export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: REAL_AI ? 10 * 60_000 : 3 * 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  outputDir: "test-results",
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  use: {
    baseURL: WEB_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: setting("E2E_VIDEO") === "off" ? "off" : "retain-on-failure",
    acceptDownloads: true,
  },
  projects: [{
    name: "chromium",
    use: {
      ...devices["Desktop Chrome"],
      viewport: { width: 1440, height: 900 },
      // Optional: use an installed Chrome instead of Playwright's own browser.
      ...(chromePath ? { launchOptions: { executablePath: chromePath } } : {}),
    },
  }],
  webServer: [
    ...(REAL_AI ? [] : [{
      command: `${python} -I e2e/fake_ai.py ${PORTS.ai}`,
      url: `http://127.0.0.1:${PORTS.ai}/health`,
      reuseExistingServer: false,
      timeout: 30_000,
    }]),
    {
      command: `${JSON.stringify(uvicorn)} app.main:app --app-dir ${JSON.stringify(path.join(ROOT_DIR, "backend"))}${envFile} --host 127.0.0.1 --port ${PORTS.api}`,
      url: `http://127.0.0.1:${PORTS.api}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        FRONTEND_URL: `${WEB_URL},http://127.0.0.1:${PORTS.web}`,
        VOYAGE_PROXY_SECRET: PROXY_SECRET,
        PLANNER_RATE_LIMIT_PER_HOUR: "1000",
        TRUST_PROXY_HEADERS: "false",
        ...(REAL_AI ? {} : { OPENROUTER_API_KEY: "e2e-stand-in", OPENROUTER_BASE_URL: `http://127.0.0.1:${PORTS.ai}/api/v1` }),
      },
    },
    {
      command: `npx next dev -p ${PORTS.web}`,
      url: WEB_URL,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        NEXT_PUBLIC_VOYAGE_API_URL: API_URL,
        VOYAGE_API_URL: `http://127.0.0.1:${PORTS.api}`,
        VOYAGE_PROXY_SECRET: PROXY_SECRET,
        NEXT_PUBLIC_SITE_URL: WEB_URL,
        ...(SUPABASE_URL ? { NEXT_PUBLIC_SUPABASE_URL: SUPABASE_URL } : {}),
        ...(SUPABASE_PUBLISHABLE_KEY ? { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: SUPABASE_PUBLISHABLE_KEY } : {}),
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  ],
});

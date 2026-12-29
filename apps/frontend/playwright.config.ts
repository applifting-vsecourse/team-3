import { fileURLToPath } from "node:url"
import { defineConfig, devices } from "@playwright/test"

// ports of their own, so the running dev servers and their database stay out of it
const API = "http://localhost:4150"
const APP = "http://localhost:3150"

// each run adds users and events, so it never falls back to the dev database in apps/backend/.env
const databaseUrl = process.env.E2E_DATABASE_URL
if (!databaseUrl) {
  throw new Error(
    "Set E2E_DATABASE_URL to a throwaway database (apps/frontend/README.md › pnpm test:e2e).",
  )
}

export default defineConfig({
  testDir: "./e2e",
  testMatch: "*.e2e.ts",
  // the flow takes about 15 s; the rest is for a slow CI machine
  timeout: 90_000,
  expect: { timeout: 10_000 },
  forbidOnly: Boolean(process.env.CI),
  // no retries: a test that passes only sometimes should be seen, not hidden
  retries: 0,
  reporter: "list",
  use: {
    baseURL: APP,
    locale: "cs-CZ",
    timezoneId: "Europe/Prague",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    { name: "mobile", use: devices["Pixel 7"] },
  ],
  webServer: [
    {
      // builds into dist, the dev server runs from dist-dev; the catalog alone, no demo data
      command: "pnpm build && pnpm migrate && node dist/scripts/seed/seed.script && node dist/main",
      cwd: fileURLToPath(new URL("../backend", import.meta.url)),
      url: `${API}/api/activities`,
      timeout: 180_000,
      env: {
        NODE_ENV: "test",
        PORT: "4150",
        BACKEND_URL: API,
        FRONTEND_URL: APP,
        DATABASE_URL: databaseUrl,
        BETTER_AUTH_SECRET: "e2e-only-secret-e2e-only-secret-e2e",
        // verification e-mails open in the app, nothing is ever sent
        SIMULATED_INBOX: "true",
        SEED_DEMO_DATA: "false",
        // the paid plan on in both apps, as on staging; the two must match
        PREMIUM_ENABLED: "true",
        RESEND_API_KEY: "",
        SMTP_HOST: "",
      },
    },
    {
      command:
        "pnpm exec vite build --outDir e2e-build && pnpm exec vite preview --outDir e2e-build --port 3150 --strictPort",
      url: APP,
      timeout: 180_000,
      env: {
        VITE_API_URL: `${API}/api`,
        VITE_BETTER_AUTH_URL: API,
        VITE_PUBLIC_URL: APP,
        VITE_PREMIUM_ENABLED: "true",
        // CI has linted and type-checked by now; again it would take most of this build
        SKIP_BUILD_CHECKS: "true",
      },
    },
  ],
})

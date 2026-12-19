import { randomBytes } from "node:crypto"
import { defineConfig, devices } from "@playwright/test"

// One new account for the whole run, made here (before the workers start) so every worker sees the same one.
// Not a ".test" address: some services refuse those. The password is random and only ever lives in this process.
process.env.E2E_EMAIL ??= `e2e-${Date.now()}@example.com`
process.env.E2E_PASSWORD ??= `${randomBytes(12).toString("base64url")}Aa1!`

const SIGNED_IN = "e2e/.auth/user.json"

export default defineConfig({
  testDir: "e2e",
  // Failed tests leave snapshots and traces here. NOT inside the app's own folders: the running `next dev` scans every file there for
  // CSS class names, and text from a snapshot can turn into a CSS error that breaks every page ("Parsing CSS source code failed").
  outputDir: "node_modules/.cache/playwright",
  timeout: 60_000, // the first visit to a page in `next dev` compiles it
  workers: 1, // one shared account and one database: tests run one after the other
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
    locale: "en-US", // the texts the tests look for are the English ones
    trace: "retain-on-failure", // a failed test leaves <outputDir>/<name>/trace.zip: `pnpm exec playwright show-trace <file>`
    // Already have Chrome? E2E_CHROME=1 uses it. Otherwise: pnpm exec playwright install chromium
    channel: process.env.E2E_CHROME ? "chrome" : undefined,
  },
  projects: [
    // makes the account through the real sign-up page and the real email, and saves that signed-in browser
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "chromium", use: { ...devices["Desktop Chrome"], storageState: SIGNED_IN }, dependencies: ["setup"] },
  ],
  // starts the web app, the API and the worker (as `pnpm dev` does) unless they already run. The Docker services must be up: `pnpm first-run`.
  webServer: { command: "pnpm dev", cwd: "../..", url: "http://localhost:3000/login", reuseExistingServer: true, timeout: 120_000 },
})

import { expect, test as setup } from "@playwright/test"
import { account, confirmEmail } from "./support"

// Runs first. It is also the test of the whole sign-up path: the page, the API, the email, the confirmation.
setup("a new person signs up, confirms the email and lands signed in", async ({ page }) => {
  await page.goto("/signup")
  await page.getByLabel("Name", { exact: true }).fill(account.name)
  await page.getByLabel("Email", { exact: true }).fill(account.email)
  await page.getByLabel("Password", { exact: true }).fill(account.password)
  await page.getByRole("button", { name: "Create account" }).click()

  await confirmEmail(page, account.email)

  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole("heading", { name: "Hello, E2E" })).toBeVisible()
  // the other tests start from this signed-in browser
  await page.context().storageState({ path: "e2e/.auth/user.json" })
})

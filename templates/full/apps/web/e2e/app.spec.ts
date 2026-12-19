import { expect, test } from "@playwright/test"
import { account } from "./support"

test("a todo that is added shows in the list, and is still there after a reload", async ({ page }) => {
  const title = `Buy milk ${Date.now()}`
  await page.goto("/dashboard/todos")
  await page.getByRole("button", { name: "New todo" }).click()
  await page.getByRole("dialog").getByLabel("Title").fill(title)
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click()
  await expect(page.getByRole("cell", { name: title, exact: true })).toBeVisible()

  await page.reload() // it came from the database, not only from the screen
  await expect(page.getByRole("cell", { name: title, exact: true })).toBeVisible()
})

test("signed out, /dashboard asks to sign in and comes back after", async ({ browser }) => {
  const page = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage()
  await page.goto("/dashboard/todos")
  await expect(page).toHaveURL(/\/login\?next=/)

  await page.getByLabel("Email", { exact: true }).fill(account.email)
  await page.getByLabel("Password", { exact: true }).fill("not-the-password")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page.getByText("That email and password do not match.")).toBeVisible()

  await page.getByLabel("Password", { exact: true }).fill(account.password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard\/todos$/) // back where it was going

  // sign out (this signs out only this browser's session, not the saved one the other tests use)
  await page.getByRole("button", { name: new RegExp(account.name) }).click()
  await page.getByRole("menuitem", { name: "Sign out" }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.goto("/dashboard")
  await expect(page).toHaveURL(/\/login\?next=/)
})

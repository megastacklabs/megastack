import { expect, test } from "@playwright/test"
import { DEMO_ITEMS, formatPrice, itemName, lineTotals } from "@workspace/contracts"

// These use whatever DEMO_ITEMS is now, so they keep working after you replace the demo items.
const [item] = DEMO_ITEMS
const name = itemName(item.id, "en")

test("anyone can look at the shop; an account is needed to buy and to see orders", async ({ browser }) => {
  const page = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage()
  await page.goto("/shop")
  await expect(page.getByRole("heading", { name: "Shop" })).toBeVisible()
  await expect(page.getByRole("cell", { name })).toBeVisible()
  await expect(page.getByRole("cell", { name: formatPrice(item.price, "en") })).toBeVisible()
  await expect(page.getByRole("spinbutton", { name: `Quantity of ${name}` })).toHaveCount(0) // no buy form yet

  await page.getByRole("link", { name: "Sign in to buy" }).click()
  await expect(page).toHaveURL(/\/login\?next=%2Fshop$/)

  await page.goto("/orders")
  await expect(page).toHaveURL(/\/login\?next=%2Forders$/)
})

test("a signed-in customer's total follows the quantities", async ({ page }) => {
  await page.goto("/shop")
  const pay = page.getByRole("button", { name: /^Pay/ })
  await page.getByRole("spinbutton", { name: `Quantity of ${name}` }).fill("2")

  const total = formatPrice(lineTotals([{ id: item.id, qty: 2 }]).total, "en")
  // the shop wraps prices in invisible direction marks (for Arabic): take them out before comparing
  await expect.poll(async () => (await pay.textContent())?.replace(/[\u2066\u2069\s]+/g, " ").trim()).toBe(`Pay ${total}`)
})

test("a customer is not let into Sales", async ({ page }) => {
  await page.goto("/dashboard/sales")
  await expect(page.getByRole("heading", { name: "You do not have access to this page" })).toBeVisible()
})

test("a customer can open their orders page", async ({ page }) => {
  await page.goto("/orders")
  await expect(page.getByRole("heading", { name: "My orders" })).toBeVisible()
  await expect(page).toHaveURL(/\/orders$/)
})

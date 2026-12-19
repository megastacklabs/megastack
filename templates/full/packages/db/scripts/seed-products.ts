import { seedProducts } from "../src/sample-products"

/**
 * Invented products to try the search on:
 *   pnpm --filter @workspace/db seed-products
 * Safe to run again: it updates the same rows.
 */
console.log(`${await seedProducts()} sample products are in the database.`)
process.exit(0)

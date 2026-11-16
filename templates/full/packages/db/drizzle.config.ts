import path from "node:path"
import { defineConfig } from "drizzle-kit"

// One .env at the repo root. Already-set variables (Infisical, CI) are never overwritten.
try {
  process.loadEnvFile(path.resolve(process.cwd(), "../../.env"))
} catch {
  // no .env file: the variables come from the environment
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL! },
  schemaFilter: ["public"],
  strict: true,
})

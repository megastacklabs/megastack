import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import * as schema from "./schema/index"

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env.")
}

// Next.js dev rebuilds modules on every HMR cycle. Without this guard you leak
// a connection pool per reload and exhaust Postgres within minutes.
const globalForDb = globalThis as unknown as {
  __megastackSql?: ReturnType<typeof postgres>
}

const sql = globalForDb.__megastackSql ?? postgres(connectionString, { max: 10 })

if (process.env.NODE_ENV !== "production") {
  globalForDb.__megastackSql = sql
}

export const db = drizzle(sql, { schema })
export type Db = typeof db
/** The handle a transaction callback is given. */
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

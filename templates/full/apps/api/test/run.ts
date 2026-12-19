import { spawnSync } from "node:child_process"
import { freshDatabase } from "@workspace/db/test-database"

/**
 * The API tests run the real app on a database of their own (never your data, and not the one the database tests use:
 * they run at the same time). Redis is the one from compose.yaml.
 */
const url = await freshDatabase(process.env.DATABASE_URL!, "_api_test")

const run = spawnSync(process.execPath, ["--import", "tsx", "--test", "--test-concurrency=1", "--test-timeout=30000", ...(process.argv.length > 2 ? process.argv.slice(2) : ["test/*.test.ts"])], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: url },
})
process.exitCode = run.status ?? 1 // not exit(): on Windows Node crashes when made to quit while a connection is still closing

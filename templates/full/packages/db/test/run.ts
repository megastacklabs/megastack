import { spawnSync } from "node:child_process"
import { freshDatabase } from "../src/test-database"

/**
 * Database tests never touch your data: they run in `<your database>_test`, rebuilt from the migrations on every run
 * (which also proves the migrations work on an empty database). One file at a time: they share that database.
 * `pnpm test test/todos.test.ts` runs only the files you name.
 */
const url = await freshDatabase(process.env.DATABASE_URL!, "_test")

const run = spawnSync(process.execPath, ["--import", "tsx", "--test", "--test-concurrency=1", ...(process.argv.length > 2 ? process.argv.slice(2) : ["test/*.test.ts"])], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: url },
})
process.exitCode = run.status ?? 1 // not exit(): on Windows Node crashes when made to quit while a connection is still closing

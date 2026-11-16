import path from "node:path"
import type { NextConfig } from "next"
import createNextIntlPlugin from "next-intl/plugin"

const withNextIntl = createNextIntlPlugin("./i18n/request.ts")

// One .env at the repo root. Variables that are already set (Infisical, CI, Docker) are never overwritten.
try {
  process.loadEnvFile(path.resolve(import.meta.dirname, "../../.env"))
} catch {
  // no .env file: the variables come from the environment
}

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source: Next compiles them.
  transpilePackages: ["@workspace/ui", "@workspace/db", "@workspace/contracts", "@workspace/i18n"],
  // The Postgres driver must stay a real Node module, not bundled.
  serverExternalPackages: [
    "postgres",
    // @feature worker
    // The queue client talks to Redis from the server and must stay a real Node module too.
    "bullmq",
    "ioredis",
    // @end
  ],
  // @feature roles
  // Lets a page call `forbidden()` (the 403 page, app/forbidden.tsx).
  experimental: { authInterrupts: true },
  // @end
  // @feature docker
  // A self-contained server for the Docker image (the Dockerfile copies .next/standalone).
  output: "standalone",
  outputFileTracingRoot: path.resolve(import.meta.dirname, "../.."),
  // @end
}

export default withNextIntl(nextConfig)

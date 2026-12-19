# syntax=docker/dockerfile:1
#
# One file, one image per app:
#   docker build --target web --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t megastack-web .
#   docker build --target api -t megastack-api .
# or all of them, pushed to your registry, with `pnpm release` (deploy/release.mjs), or by GitHub on every push to main
# (.github/workflows/release.yml). deploy/README.md explains the lot.
# The migrations must be in the repo first: `pnpm db:generate`, then commit packages/db/drizzle.
# Every value in .env.example is given to the containers as environment variables when they run (never baked in),
# except NEXT_PUBLIC_*: the browser's JavaScript carries those, so the web image is BUILT with them.

FROM node:26-slim AS base
WORKDIR /app
# pnpm at exactly the version package.json names, so the image and the repo cannot disagree.
COPY package.json ./
RUN npm install -g "pnpm@$(node -p "require('./package.json').packageManager.split('@')[1]")" turbo@2.11.11

# Each app cut down to itself and the packages it uses (Turborepo's Docker recipe).
FROM base AS prune
COPY . .
RUN turbo prune @workspace/web --docker --out-dir out/web
RUN turbo prune @workspace/api --docker --out-dir out/api
# @feature worker
RUN turbo prune @workspace/worker --docker --out-dir out/worker
# @end

# ---------------------------------------------------------------- web
FROM base AS web-build
COPY --from=prune /app/out/web/json/ .
RUN pnpm install --frozen-lockfile
COPY --from=prune /app/out/web/full/ .
# After the install: with NODE_ENV=production pnpm would skip the devDependencies the build needs.
ENV NODE_ENV=production
ARG NEXT_PUBLIC_API_URL
RUN test -n "$NEXT_PUBLIC_API_URL" || (echo "pass --build-arg NEXT_PUBLIC_API_URL=<the address the BROWSER uses for the API>" && exit 1)
# `next build` loads every route. packages/db refuses to load without a URL, and the upload route sets up its storage
# client at once: these are placeholders for this ONE command, with nothing behind them. A page that really queries
# at build time fails loudly. The running container reads the real values from its environment.
RUN DATABASE_URL=postgresql://build:none@127.0.0.1:1/no-database-at-build \
# @feature uploads
    S3_ENDPOINT=http://storage.invalid S3_ACCESS_KEY_ID=build-only S3_SECRET_ACCESS_KEY=build-only \
# @end
    turbo build --filter=@workspace/web

FROM node:26-slim AS web
WORKDIR /app
# HOSTNAME: Docker sets it to the container id, and Next would listen only on that.
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=web-build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=web-build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=prune --chown=node:node /app/deploy/entrypoint.mjs ./deploy/entrypoint.mjs
USER node
EXPOSE 3000
# The entrypoint refuses to start while one of these is missing (deploy/entrypoint.mjs), then starts Next.
CMD ["node", "deploy/entrypoint.mjs", \
  "--require=DATABASE_URL,WEB_URL", \
# @feature worker
  "--require=REDIS_URL", \
# @end
# @feature uploads
  "--require=S3_ENDPOINT,S3_ACCESS_KEY_ID,S3_SECRET_ACCESS_KEY,MEDIA_BASE_URL", \
# @end
  "--", "node", "apps/web/server.js"]

# ---------------------------------------------------------------- api
FROM base AS api
COPY --from=prune /app/out/api/json/ .
RUN pnpm install --frozen-lockfile
COPY --from=prune /app/out/api/full/ .
COPY --from=prune /app/deploy/entrypoint.mjs ./deploy/entrypoint.mjs
ENV NODE_ENV=production PORT=3001
USER node
WORKDIR /app/apps/api
EXPOSE 3001
# --migrate: applies the new migrations under a lock, then starts (deploy/entrypoint.mjs). No --require here: the API
# checks its whole environment itself and names what is missing (src/lib/env.ts).
CMD ["node", "../../deploy/entrypoint.mjs", "--migrate", "--", "node", "--import", "tsx", "src/index.ts"]
# @feature worker

# ---------------------------------------------------------------- worker
FROM base AS worker
COPY --from=prune /app/out/worker/json/ .
RUN pnpm install --frozen-lockfile
COPY --from=prune /app/out/worker/full/ .
COPY --from=prune /app/deploy/entrypoint.mjs ./deploy/entrypoint.mjs
ENV NODE_ENV=production
USER node
WORKDIR /app/apps/worker
# The worker checks its own environment too (src/env.ts).
CMD ["node", "../../deploy/entrypoint.mjs", "--", "node", "--import", "tsx", "src/index.ts"]
# @end

# Deploying with Docker

These files do the work. This page says what each one is for, then walks through a first deploy.

| File | What it does | When it runs |
|---|---|---|
| `Dockerfile` (repo root) | Builds one image per app (`web`, `api`, `worker`) from the same file | When you build |
| `deploy/entrypoint.mjs` | The first thing every container runs: checks its settings, applies database migrations, starts the app | Every time a container starts |
| `deploy/release.mjs` | Builds the images, pushes them to your registry, asks your host to deploy them | When you run `pnpm release` |
| `.github/workflows/release.yml` | Runs `release.mjs` on GitHub's machines, so you do not build on your own computer | When you push to `main` |

You can use the `Dockerfile` alone. The scripts make it safe (`entrypoint.mjs`) and one command (`release.mjs`); the workflow
makes it zero commands.

## The Dockerfile

One file with a named target per app:

```bash
docker build --target web --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t megastack-web .
docker build --target api -t megastack-api .
<!-- @feature worker -->
docker build --target worker -t megastack-worker .
<!-- @end -->
```

- Each image contains only its own app and the packages it uses (`turbo prune`), so a change in one app does not
  rebuild the others.
- The web image is a Next.js "standalone" server: small, without `node_modules` you do not need.
- **Settings are not inside the images.** Everything in `.env.example` is given to a container when it runs. The one
  exception is `NEXT_PUBLIC_API_URL`: the browser's JavaScript carries it, so it is fixed when the web image is built.
- **Commit your migrations first.** The api image carries `packages/db/drizzle`; run `pnpm db:generate` and commit
  the result before you build.

## Domain names

**Name the API `api.` + the website's name:** `shop.example.com` and `api.shop.example.com`. Set `WEB_URL` and `API_URL`
to those addresses.

The sign-in cookie is set for the part the two names share (`apps/api/src/lib/cookie-domain.ts`), and every host under
that part receives it. Two names that share nothing (`example.com` and `api.other.com`) cannot sign anyone in.

## entrypoint.mjs

```
node deploy/entrypoint.mjs [--migrate] [--require=A,B] -- <command>
```

| Part | What it does | Why |
|---|---|---|
| `--require=A,B` | Stops with `missing environment variables: A` when one is not set. It prints names, never values. | A half-configured container otherwise starts fine and fails later, on the first request that needs the value. |
| `--migrate` | Applies new migrations before the app starts, holding a Postgres advisory lock. | When two containers start together, one migrates and the other waits. Without the lock both would try, and one would crash. |
| `-- <command>` | Starts the app and passes `SIGTERM` on to it. | `docker stop` then lets the app finish its work instead of killing it. |

Who uses what (the `CMD` lines of the `Dockerfile`):

- **api**: `--migrate`. It is the only image that migrates. It needs no `--require`: the API checks its whole
  environment itself and lists what is wrong (`apps/api/src/lib/env.ts`).
- **web**: `--require` with the variables the web server reads. Next.js has no such check of its own.
<!-- @feature worker -->
- **worker**: neither flag. It checks its own environment (`apps/worker/src/env.ts`).
<!-- @end -->

Because only the api migrates, **deploy the api first** (or let the others restart once): a web page that needs a new
column fails until the api has applied the migration.

Adding a variable the web server cannot run without? Add its name to the `--require` list in the `Dockerfile`.

## release.mjs

```bash
pnpm release          # every app
pnpm release api      # only the ones you name
```

It builds the images on your machine, tags each one with the git commit (`:a1b2c3d`) and `:latest`, pushes them, and
then calls your host's deploy webhooks. It refuses to run with uncommitted changes, so a tag always matches a commit,
and when no migration creates the tables yet (run `pnpm first-run`, then commit `packages/db/drizzle`).

| Variable | Needed | What it is |
|---|---|---|
| `REGISTRY` | yes | Where the images go: `ghcr.io/you`, `registry.example.com/shop`, ... Run `docker login` for it once. |
| `NEXT_PUBLIC_API_URL` | for `web` | The address the browser uses for the API. |
| `DEPLOY_HOOK_<APP>` (`DEPLOY_HOOK_WEB`, `DEPLOY_HOOK_API`, ...) | no | A URL that gets a `POST` after every image is pushed. Dokploy, Coolify, Render and most hosts give each app one. |
| `RELEASE_PLATFORM` | no | The server's platform. Default `linux/amd64`. |

Images are named `<REGISTRY>/megastack-web`, `<REGISTRY>/megastack-api`, and so on.

Why build on your machine: a small server can run these apps but often cannot build them (`next build` needs much
more memory than serving). The server only pulls finished images.

**To roll back**, point the app at an older commit tag in your host's settings.

## Build on GitHub

`.github/workflows/release.yml` does what `pnpm release` does, on GitHub's machines, each time you push to `main` (and
when you press "Run workflow" on the repository's Actions page). It runs the same `deploy/release.mjs`, so the images
have the same names and tags, and it pushes them to GitHub's own registry, `ghcr.io/<your GitHub name>`. There is no
login to set up: GitHub gives the workflow a token for that.

**Turn it on** in the repository's Settings, under *Secrets and variables*, *Actions*:

| Where | Name | What |
|---|---|---|
| Variables | `NEXT_PUBLIC_API_URL` | The address the browser uses for the API. **Until you set it the workflow does nothing**: each run shows as skipped. |
| Variables | `RELEASE_PLATFORM` | Only when your server is not an ordinary amd64 one, for example `linux/arm64`. |
| Secrets | `DEPLOY_HOOK_<APP>` (`DEPLOY_HOOK_WEB`, `DEPLOY_HOOK_API`, ...) | Optional: your host's deploy webhooks. They are secrets, because anyone who has the address can start a deploy. |

**Your host must be allowed to pull the images.** A new image on `ghcr.io` is usually private. Give your host a registry
login (`ghcr.io`, your GitHub name, and a *classic* personal access token that has only `read:packages`), or make the
package public on its GitHub page. A public image can be read by anyone: it holds your built code but no settings,
because those are given to the container when it runs.

Two pushes in a row are built one after the other, so `:latest` always ends on the newest commit. Nothing is cached
between runs, so every push builds every app again; on a private repository that uses the free Actions minutes of your
plan. To build only now and then, change `on:` in the workflow to `workflow_dispatch:` alone.

## A first deploy, step by step

1. Create a Postgres database and a Redis on your host.
2. `pnpm db:generate`, then commit `packages/db/drizzle`.
3. `docker login <your registry>`, then:
   ```bash
   REGISTRY=ghcr.io/you NEXT_PUBLIC_API_URL=https://api.example.com pnpm release
   ```
   Or let GitHub do it: push to `main` after setting the variable in "Build on GitHub" above.
4. On your host, create one app per image and give each the variables from `.env.example` with production values:
   - a new `BETTER_AUTH_SECRET` (32+ random characters), never the example one;
   - `WEB_URL` and `API_URL` = your public addresses;
   - `API_INTERNAL_URL` = the api's address inside the host's network (for example `http://api:3001`);
   - `TRUST_PROXY=true` only if a reverse proxy you control sits in front of the api.
5. Start the api first. Its log shows `the database has N migrations applied`, then `listening`.
6. Start the others. Put each app's deploy webhook in `DEPLOY_HOOK_*` and the next release is one command.

To try the images on your own machine first, start the local services (`docker compose up -d`) and run the images on
the same Docker network with an env file whose hosts are the service names (`postgres`, `redis`, `mailpit`).

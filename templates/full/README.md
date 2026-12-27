# Megastack

A Turborepo + pnpm monorepo: **Next.js**, **Hono**, **Drizzle + PostgreSQL**, **Better Auth**, **Zod**,
**react-hook-form**, **TanStack Table v9** and **shadcn/ui** (on base-ui), with the database, the validation schemas and
the TypeScript config shared between the apps.

## First run

Docker Desktop must be running. Then, in this folder:

```bash
pnpm first-run                # makes .env, starts Postgres, Redis and a fake mail server, creates the tables
pnpm dev                      # starts everything
```

`pnpm first-run` is safe to run again. It never changes a `.env` that exists, it works only with a database on your
own computer (it refuses any other `DATABASE_URL`), and when no migration creates the tables yet it writes the first
one: commit `packages/db/drizzle`. The same by hand:

```bash
cp .env.example .env
docker compose up -d          # Postgres, Redis, a fake mail server (Mailpit)
pnpm db:generate              # only the first time: writes a migration from packages/db/src/schema
pnpm db:migrate               # applies it
```

| What | Where |
|---|---|
| The web app | http://localhost:3000 |
| The API | http://localhost:3001 (`/health`, `/api/v1/todos`) |
| Every email the app sends | http://localhost:8025 (Mailpit) |
<!-- @feature uploads -->
| The storage console | http://localhost:9001 (the `S3_*` keys in `.env`) |
<!-- @end -->

Sign up at `/signup`. The confirmation email appears in Mailpit.

<!-- @feature search -->
**Try the product search:** run `pnpm --filter @workspace/db seed-products` (16 sample products), then open
**Products** in the sidebar. It finds half words ("keyb"), other forms of a word ("chargers"), part of a code and
small typos ("hedphones"). How it works, and what to know before you change it: `AGENTS.md`.
<!-- @feature mobile -->
The phone app has the same search on its **Products** tab (so far tried on Android only).
<!-- @end -->
<!-- @end -->

Dates and times are shown in `Europe/Istanbul` time: change `timeZone` in `packages/i18n/src/config.ts`.

If a port is taken on your machine, set another one for the container and use the same number in `.env`:
`POSTGRES_PORT=15432 REDIS_PORT=16379 docker compose up -d`.

## What is where

```
apps/
  web/         Next.js 16: sign-in, a dashboard, an example form and table (sorted and searched by Postgres)
  api/         Hono + Better Auth: /api/auth/*, /api/v1/*
<!-- @feature worker -->
  worker/      BullMQ worker (its own process)
<!-- @end -->
<!-- @feature mobile -->
  mobile/      Expo (React Native): sign-in and the todos, through the API
<!-- @end -->
packages/
<!-- @feature payment -->
  payments/    The iyzico client: signed requests, card info, 3D Secure, lookup, refund (no database)
<!-- @end -->
  db/          Drizzle schema, migrations and the QUERIES both web and api call
  contracts/   Zod schemas shared by web and api (and the roles)
<!-- @feature worker -->
  queue/       Job names and payload schemas, and the code that adds jobs
<!-- @end -->
  i18n/        The message files (one JSON per language)
  emails/      React Email templates + the SMTP sender
  ui/          shadcn components (base-ui)
  typescript-config/  eslint-config/
```

## Tests

```bash
pnpm first-run                # the database tests need Postgres, the API tests Redis, and your migrations
pnpm test
```

The tests never touch your data: they run in `<database>_test` and `<database>_api_test`, built again from your
migrations every time. A new feature gets its test first: write it, watch it fail, then make it pass. The rules for
writing them are in `AGENTS.md`.

| Where | What it checks |
|---|---|
| `packages/contracts/test` | the shared rules: a title, a sign-up, Arabic digits (no database needed) |
| `packages/db/test` | every query: who sees what, pages, sorting, search |
| `apps/api/test` | the API app itself: `/health`, and that every route asks for a sign-in |
<!-- @feature payment -->
| `packages/payments/test`, `packages/db/test/{orders,payments,refunds}.test.ts`, `apps/api/test/orders.test.ts` | paying and refunding against a **fake** iyzico (no internet, no keys): signed requests, prices set by the server, a card refused, no answer from iyzico, money taken for another order, a refund sent once |
<!-- @end -->
| `scripts/first-run.test.mjs` | the small rules of `pnpm first-run`: only a local database, a new secret, a taken port (no Docker needed) |
<!-- @feature docker -->
| `scripts/deploy.test.mjs` | the GitHub release workflow and `deploy/release.mjs` agree on the apps and the registry (no Docker needed) |
<!-- @end -->
<!-- @feature demo -->
| `packages/*/test/demo.test.ts`, `apps/api/test/demo.test.ts` | the demo site: both locks, what the reset keeps and removes, sign-up closed, demo accounts locked, the emailed sign-in and its time limit |
<!-- @end -->
<!-- @feature i18n -->
| `packages/i18n` | every language has the same messages as English |
<!-- @end -->
<!-- @feature mobile -->
<!-- @feature i18n -->
| `apps/mobile/test` | what the phone's `t()` writes, plurals in every language |
<!-- @end -->
<!-- @end -->

<!-- @feature e2e -->
### Browser tests

`pnpm test` never opens a browser. The browser tests (`pnpm test:e2e`, in `apps/web/e2e`) do: they use the real app the way a person does.

```bash
pnpm first-run                                   # Docker services up, migrations (once)
pnpm --filter @workspace/web exec playwright install chromium   # a browser for the tests (once)
pnpm test:e2e
```

Already have Chrome? Then skip the download and set `E2E_CHROME=1`: Git Bash `E2E_CHROME=1 pnpm test:e2e`, PowerShell `$env:E2E_CHROME=1; pnpm test:e2e`.

- It starts `pnpm dev` itself, unless the app is already running on port 3000.
- Each run makes a **new account** in your local database (`e2e-<time>@example.com`, a random password), through the real sign-up page and the real email from Mailpit. The app allows 5 new accounts in 10 minutes from one address (`apps/api/src/lib/auth.ts`), so running it many times in a row fails at sign-up until the window has passed.
- What it checks: sign up, confirm the email, land signed in; add a todo and see it after a reload; signed out, a page asks to sign in and comes back after; sign out.
<!-- @feature payment -->
- The shop (`e2e/shop.spec.ts`): anyone can look, buying needs an account, the total follows the quantities, and a customer cannot open Sales. It never pays: no iyzico keys are needed.
<!-- @end -->
- The tests look for the **English** texts, so keep English as the first language, or change the texts in `apps/web/e2e`. `DEMO_SITE` must be `false` (the demo site closes sign-up).
- A failed test leaves a trace in `apps/web/node_modules/.cache/playwright`: `pnpm --filter @workspace/web exec playwright show-trace <folder>/trace.zip`.
- The tests read the confirmation email from Mailpit's web address, `http://localhost:8025`. If your Mailpit is somewhere else, set `E2E_MAILPIT_URL` (for example `E2E_MAILPIT_URL=https://mailpit.home.lan pnpm test:e2e`). It has to be a Mailpit: a normal mail provider gives the tests no way to read the email.
<!-- @end -->

## Continue on another computer

Everything that makes the project is in git, except the four things listed at the end.

1. Install **Git**, **Node** (the version in `package.json`, under `engines`), **pnpm** (`corepack enable` picks the version
   in `packageManager`) and **Docker Desktop**.
2. `git clone` your repository and open its folder.
3. Put your `.env` in it. It is not in git on purpose, because it holds secrets: copy it from the old computer or from
   your secret manager (`pnpm dev:infisical` runs the apps with Infisical's values). With no `.env`, the next step makes a
   new one from `.env.example`, which is fine for local work.
4. `pnpm first-run`, then `pnpm dev`. If a port is taken, the message says which setting to change.

What does **not** travel through git:

- **The secrets in `.env`** (step 3).
- **The rows in your local database.** A new computer starts empty. The tables come back from `packages/db/drizzle`, so
  commit that folder every time you run `pnpm db:generate`.
<!-- @feature search -->
  `pnpm --filter @workspace/db seed-products` loads the sample products again.
<!-- @end -->
<!-- @feature uploads -->
- **Files uploaded to local storage** (the `rustfs` container's disk).
<!-- @end -->
- **What an AI coding tool remembered on the old computer.** `AGENTS.md` and the files in the repo are the shared
  memory: write a decision there and the next computer knows it too.
<!-- @feature mobile -->

The phone app needs Expo Go or a development build on the new computer's phone or simulator: see "The mobile app" below.
<!-- @end -->

## Services on another machine

Postgres, Redis and the mail server do not have to run in Docker on this computer: every app reads their addresses from `.env`.
Put the other machine's addresses in `DATABASE_URL`, `REDIS_URL` and `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE`
(and `SMTP_USER` / `SMTP_PASS` if that mail server needs a login).
<!-- @feature uploads -->
For storage, set the `S3_*` settings and `MEDIA_BASE_URL`: both addresses must be ones **your browser** can open, because uploads go from the browser straight to storage.
<!-- @end -->

- **`pnpm first-run` refuses a database that is not on this computer.** It starts Docker and changes tables, so it only does that for `localhost`, `127.0.0.1` or `[::1]`. For another database, create the empty database on that server, then run `pnpm db:migrate` yourself (and `pnpm db:generate` once, on the first computer only, then commit `packages/db/drizzle`).
- **`pnpm test` needs permission to create databases.** It drops and builds `<database>_test` and `<database>_api_test` on the same server as `DATABASE_URL`, so the database user needs `CREATEDB`.
- **Give each project its own Redis database number** (`redis://host:6379/2`).
<!-- @feature worker -->
  The job queues have no project prefix, so two projects on one Redis database would pick up each other's jobs.
<!-- @end -->
  (Sign-in data is prefixed with the project's name, so that part never mixes.)
- **Docker's ports are open to your network.** `compose.yaml` publishes Postgres, Redis and the mail server on every interface, with the password `postgres`. On a shared network, write `"127.0.0.1:5432:5432"` instead of `"${POSTGRES_PORT:-5432}:5432"` (and the same for Redis and the mail server). The development servers also listen on every interface. Never expose any of this to the internet.

<!-- @feature demo -->
## Demo site

A copy of the app that puts itself back to the start every hour, so people can try it and break nothing. Nobody signs
up: a visitor types their email on the sign-up page and gets a sign-in that works for 60 minutes.

1. Make a database whose name ends in `_demo` and point `DATABASE_URL` at it.
2. Set `DEMO_SITE=true` and a password (8 characters or more) for each shared login:

   | Login | Password setting |
   |---|---|
   | `demo-user@example.com` | `DEMO_USER_PASSWORD` |
<!-- @feature roles -->
   | `demo-admin@example.com` | `DEMO_ADMIN_PASSWORD` |
<!-- @end -->

3. `pnpm db:migrate`, then `pnpm --filter @workspace/api demo-logins` makes the logins. Start the apps as usual.
4. Optional: set `DEMO_OWNER_EMAIL` to get an email when a visitor asks for a sign-in.

The worker does the reset: when it starts, then every hour. What the demo does:

- **Two locks, both must be open.** The reset runs only when `DEMO_SITE` is exactly `true` AND the database name ends in
  `_demo`. On any other database it does nothing, so a wrong setting cannot wipe real data.
- **Everything goes except the sign-in tables** (`user`, `session`, `account`, `verification`): a table you add later is
  emptied too. Then `seedDemo()` (`packages/db/src/demo.ts`) puts the sample data back: a few todos for the demo user.
<!-- @feature search -->
  The 16 sample products come back too.
<!-- @end -->
  Everybody is signed out.
- **Visitor sign-ins:** invented addresses (`…@visitor.example.com`), mailed to the visitor, whose own address is not
  stored. Limits: 5 requests per IP an hour, 3 per email address a day, 50 a day in all
  (`apps/api/src/routes/demo.ts`). After 60 minutes the worker signs the account out and removes its password.
- **Demo accounts** (shared and visitor): their password, email and account cannot be changed or deleted, their sessions
  cannot be listed or ended, no email is sent to them, and sign-up is closed (the API answers 403 `DEMO_SITE`).
<!-- @feature roles -->
- **A demo admin** can only change a role and ban or unban: never a shared login, and a visitor's admin only their own
  two accounts.
<!-- @end -->
<!-- @feature social -->
- **Google sign-in is off**, and its button is not drawn.
<!-- @end -->
<!-- @feature uploads -->
- **Files** the demo accounts uploaded are deleted from storage at each reset.
<!-- @end -->
- **Not for search engines:** every page says `noindex`.
- **A "demo" banner** on every page, and while the reset runs the pages say "Back in a minute" and reload by themselves.
- Set the same `DEMO_SITE` on the web, the API and the worker. The web needs Redis too (it asks if a reset is running).

Known limits: the wipe is one transaction but the sample data is a second step, so if that fails the demo stays empty
until the next reset (the worker log says so).
<!-- @end -->

<!-- @feature payment -->
## Payments (iyzico sandbox)

A small **public shop** at `/shop` (and `/orders` for the customer's own orders), outside the dashboard, with its own top
bar: anyone can look at the items, and an account is needed to buy (an order belongs to one). It takes a card through
[iyzico](https://www.iyzico.com)'s **sandbox** (test money only), with the card form drawn by this app (iyzico's own card
page has no Arabic), the bank's 3D Secure page and an order page that updates itself. Staff get **Sales** in the dashboard
(every order, and a whole refund) and a **Dashboard** link in the shop's account menu: give yourself the `admin` role with
`pnpm --filter @workspace/db make-admin you@example.com`, then sign out and in. The home page `/` still just sends people
to sign in: point it at `/shop` or at your own landing page. It sells three **demo items you replace**:
`DEMO_ITEMS` in `packages/contracts/src/order.ts` (the prices live there and nowhere else: the API prices every order,
the browser's numbers are ignored).

**Keys.** Put your iyzico **sandbox** keys in `.env` (`IYZICO_API_KEY`, `IYZICO_SECRET_KEY`; both start with `sandbox-`), from
iyzico's sandbox merchant panel. Without them everything runs, and paying says the keys are missing. Never put live keys
here: this is a starting point, not a finished shop. Only the API and the worker read the keys.

**Test cards.** Any future expiry date, any 3-digit security code, and the SMS code `283126` on the bank page:

| Card | What happens |
|---|---|
| `5528790000000008` or `5400360000000003` | pays |
| `4111111111111129` | refused: not enough money |
| `4124111111111116` | refused: wrong security code |
| `4131111111111117` | the bank's check fails, nothing is charged |

iyzico refuses a buyer whose email ends in `.test`: sign up with another address.

**Webhook.** Not needed to try it: the order page asks every few seconds, and the worker asks iyzico about unpaid orders
every minute and expires an order nobody paid after 30 minutes. For a deployed site, register
`POST {API_URL}/api/v1/payments/iyzico/webhook` in iyzico's panel (Settings, Merchant Settings, Merchant Notifications) so
a closed browser tab still settles at once. The API **believes nothing in that message**: it only asks iyzico what became
of the payment. iyzico has no webhook for refunds: a refund is sent at once and, if iyzico does not answer, the worker
sends it again and the order page says so.

**Refunds** give the **whole** payment back and need `order:refund` (the `admin` role, so `roles` must be on).

**PCI DSS.** Because the card form is ours, card numbers pass through **your server**. This code never stores or logs
them, but a real shop has to meet PCI DSS: do not take this to live money before that is done.

**Not included** (add them when your shop needs them): instalments, saved cards, part refunds, returns, shipping steps,
order emails, discount codes, stock, VAT, a cart, and the phone app. `pnpm --filter @workspace/payments try-sandbox` talks to
the sandbox from the command line (see the top of `packages/payments/scripts/try-sandbox.ts`).
<!-- @end -->

## The rules this template follows

Read `AGENTS.md` before you change things: it lists the decisions (and the bugs behind them) so you do not repeat them.
<!-- @feature mobile -->

## The mobile app

```bash
pnpm dev                                   # the API must be running
pnpm --filter ./apps/mobile start          # then press a (Android) or i (iPhone), or scan the code with Expo Go
```

It has sign-up, sign-in and the same todos as the web app, through the API (`apps/mobile/src/lib/todos.ts` shows
the TanStack Query pattern to copy). Its forms use react-hook-form with the shared Zod schemas, through `FormField`
in `src/components/ui.tsx`. After sign-in, the phone's own bottom tab bar (`NativeTabs`) holds Todos and Settings;
Settings is drawn with `@expo/ui` (SwiftUI on iPhone, Jetpack Compose on Android).
<!-- @feature search -->
A Products tab searches like the web page: results while you type, the next ten as you scroll.
<!-- @end -->
<!-- @feature social -->
The email code is typed into six cells (`src/components/code-input.tsx`); the last digit confirms it.
<!-- @end -->
Its words come from `packages/i18n`, the same files the web app reads.

- **Finding the API.** In development the app uses the computer that runs Metro. A real build needs
  `EXPO_PUBLIC_API_URL`.
- **Fonts.** Text goes through `Txt` in `src/components/ui.tsx`, which picks the font. Use its `bold` prop, not
  `fontWeight`: Android ignores `fontWeight` with a custom font.
<!-- @feature i18n -->
- **Arabic (right to left)** mirrors the whole app, the tab bar and the headers included, once the app is closed and
  opened again (the app says so). Expo Go cannot show it: use a development build, `pnpm --filter ./apps/mobile ios`
  (Xcode) or `pnpm --filter ./apps/mobile android`.
- **Android in Expo Go needs Expo Go 58.0.6 or newer.** An older one shows a red screen after sign-in ("Can't find
  ViewManager … DropdownMenu"): it does not have the language menu's parts. Press `a` in `expo start` and accept the
  update it offers.
<!-- @end -->
- **Before a store build**, replace `ios.bundleIdentifier` and `android.package` (both `com.example.<name without
  dashes>`) in `apps/mobile/app.json` with your own.
- Tested on the iPhone simulator (iOS 27) in Expo Go and in a development build, and on an iPhone in Expo Go.
  Android (emulator, Android 17) was tested in Expo Go and in a development build, Arabic right to left included.
- **Android emulator + development build**: the app reaches the API at `localhost:3001`, so run
  `adb reverse tcp:3001 tcp:3001` (again after every restart of adb), or the first screen stays blank.
<!-- @end -->
<!-- @feature docker -->

## Deploy with Docker

One `Dockerfile` builds an image per app. `pnpm release` builds them all, pushes them to your registry and asks
your host to deploy them:

```bash
REGISTRY=ghcr.io/you NEXT_PUBLIC_API_URL=https://api.example.com pnpm release
```

Or let GitHub build them: `.github/workflows/release.yml` does the same on every push to `main` once the repository has the
variable `NEXT_PUBLIC_API_URL`.

Every container starts through `deploy/entrypoint.mjs`, which refuses to start while a setting is missing and applies
the database migrations under a lock. **Read `deploy/README.md`**: it explains each file and walks through a first
deploy.
<!-- @end -->

## AI coding tools

`.mcp.json` gives Claude Code the official MCP servers of this stack (other editors keep the same list in their own
file, e.g. `.cursor/mcp.json`):

| Server | What it knows |
| --- | --- |
| `shadcn` | the components and every public registry (`@magicui/...` and others) |
| `next-devtools` | Next.js docs, and the errors and routes of the running dev server |
| `better-auth` | the Better Auth docs and examples |

Claude Code asks once before it starts the servers of a project's `.mcp.json`: approve them.

Component registries need no setup: `pnpm exec shadcn add @magicui/marquee` (in `packages/ui`) finds the registry in
shadcn's public index by itself and writes it into `components.json`.
<!-- @feature mobile -->

`.claude/settings.json` turns on Expo's official Claude Code plugin: skills for Expo Router, Expo UI and more, and the
Expo MCP server (run `/mcp` in Claude Code once to sign in to Expo). If Claude Code does not offer to install it, run
`claude plugin install expo@claude-plugins-official`.
<!-- @end -->
<!-- @feature i18n -->

## Known issues

- With **Languages and RTL**, switching language in development shows a red "1 Issue" badge:
  `next-themes` renders an inline script that React 19 warns about when the layout remounts. It is development only and
  harmless; there is no safe local fix.
<!-- @end -->

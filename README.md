# create-megastack

One command that creates a full-stack TypeScript monorepo: a **Next.js** web app, a **Hono** API with **Better Auth**,
a shared **Drizzle + PostgreSQL** database package, and, when you want them, a background worker, file uploads, an
**Expo** mobile app, English / Arabic / Turkish with right-to-left support, a product search, a self-resetting demo
site, card payments through iyzico's sandbox, Docker deployment, and browser tests.

```bash
pnpm create megastack my-app
```

You choose the features. The project you get contains **only the code for the features you chose**, already wired
together, type-checked, linted, and covered by tests.

This page explains everything: how to start, every option, every feature, every setting, how to use services that are not
on your computer (a home server, a second computer), the tests, deployment, how the generator works inside, and what to do
when something goes wrong.

## Contents

- [Quick start](#quick-start)
- [Requirements](#requirements)
- [Choosing features and options](#choosing-features-and-options)
- [What every project contains](#what-every-project-contains)
- [The optional features, one by one](#the-optional-features-one-by-one)
  - [Roles and admin (`roles`)](#roles-and-admin-roles)
  - [Social sign-in and email codes (`social`)](#social-sign-in-and-email-codes-social)
  - [Languages and RTL (`i18n`)](#languages-and-rtl-i18n)
  - [Background worker (`worker`)](#background-worker-worker)
  - [File uploads (`uploads`)](#file-uploads-uploads)
  - [Docker deploy (`docker`)](#docker-deploy-docker)
  - [Mobile app (`mobile`)](#mobile-app-mobile)
  - [Product search (`search`)](#product-search-search)
  - [Demo site (`demo`)](#demo-site-demo)
  - [Card payments (`payment`)](#card-payments-payment)
  - [Browser tests (`e2e`)](#browser-tests-e2e)
- [Settings reference (`.env`)](#settings-reference-env)
- [Commands inside the project](#commands-inside-the-project)
- [Tests](#tests)
- [Several computers, and services that are not on your computer](#several-computers-and-services-that-are-not-on-your-computer)
- [Deploying](#deploying)
- [Security notes](#security-notes)
- [How the generator works](#how-the-generator-works)
- [Working on create-megastack itself](#working-on-create-megastack-itself)
- [Troubleshooting](#troubleshooting)
- [Questions](#questions)
- [What is new since 0.2.1](#what-is-new-since-021)
- [License](#license)

## Quick start

```bash
pnpm create megastack my-app      # asks which features you want, then installs
cd my-app
pnpm first-run                    # .env, Postgres, Redis, a fake mail server, the tables (Docker must be running)
pnpm dev                          # starts everything
```

| What | Where |
|---|---|
| The web app | http://localhost:3000 |
| The API | http://localhost:3001 (`/health`, `/api/v1/todos`) |
| Every email the app sends | http://localhost:8025 (Mailpit, a fake mail server) |
| The storage console (with `uploads`) | http://localhost:9001 (the `S3_*` keys in `.env`) |

1. Open http://localhost:3000/signup and create an account.
2. Open http://localhost:8025. The confirmation email is there. Click its link (or, with `social`, type its 6-digit
   code). You are signed in.
3. With `roles`, make yourself an admin: `pnpm --filter @workspace/db make-admin you@example.com`, then sign out and in.

`pnpm first-run` is also the command you type after cloning your project on another computer. It is safe to run again.

Prefer `npx`? `npx create-megastack my-app` does the same. The created project always uses **pnpm**.

## Requirements

| You need | Why |
|---|---|
| **Node.js 24 or newer** | The generator runs on it, and so does the project (`engines` in `package.json`) |
| **pnpm 12** | The project uses pnpm workspaces. `corepack enable` picks the right version from `packageManager` |
| **Docker** | For the local Postgres, Redis, fake mail server (and storage with `uploads`). Not needed when you point `.env` at services that are somewhere else: see [Several computers](#several-computers-and-services-that-are-not-on-your-computer) |
| **Git** | The generator runs `git init` (turn it off with `--no-git`) |
| A browser | For the browser tests (`e2e`): Chrome you already have (`E2E_CHROME=1`), or one that Playwright downloads |
| Xcode / Android Studio | Only for the phone simulators of the `mobile` feature |

The full test run (`pnpm matrix`, with browser tests) is done on Windows 11. macOS and Linux are not part of that run.

## Choosing features and options

```
create-megastack [folder] [options]
```

| Option | What it does |
|---|---|
| `folder` | Where to create the project. Its name becomes the project name, so use **lowercase letters, digits and dashes** (it must start with a letter or digit). Asked for when left out. The folder must be empty or not exist yet |
| `--yes`, `-y` | No questions: every feature |
| `--with a,b` | No questions: only these features. `--with ""` gives the base alone |
| `--without a,b` | No questions: every feature except these |
| `--scope name` | The scope of the internal packages. Default `workspace`, which gives `@workspace/db`; `--scope acme` gives `@acme/db` |
| `--no-install` | Do not run `pnpm install` |
| `--no-git` | Do not run `git init` |

```bash
pnpm create megastack my-app                                  # answer the questions
pnpm create megastack my-app --yes                            # everything
pnpm create megastack my-app --with roles,i18n                # the base + two features
pnpm create megastack my-app --without mobile,docker --scope acme
pnpm create megastack shop --with worker,roles,payment        # a shop that takes card payments in iyzico's sandbox
```

**The questions.** Without `--yes`, `--with` or `--without`, you get one list with every feature ticked. Space toggles a
feature, Enter confirms.

**Features that need another feature.** In the list, the needed feature is added for you and a line says so. With the
flags you get an error instead: `"payment" needs "worker": add it to --with or remove "payment"`.

| Feature | Needs |
|---|---|
| `uploads` | `worker` |
| `demo` | `worker` |
| `payment` | `worker` and `roles` |

Everything else combines freely. (`e2e` together with `payment` also adds the shop's browser test.)

**A bad name is refused before anything is made.** An unknown feature stops with the list of valid names. A folder that
is not empty stops. If it fails while copying, it deletes the half-made folder. A failed `pnpm install` leaves the project where it is: fix the cause and run `pnpm install` inside it.

**Payment keys.** With `payment`, the generator first says that card numbers pass through your server (PCI DSS), then asks
for your iyzico **sandbox** API key and secret. The typing is hidden and Enter skips. With `--with` or `--yes` there are no
questions, so it reads `IYZICO_API_KEY` and `IYZICO_SECRET_KEY` from the **environment**, never from a command-line flag
(flags stay in your shell history). Do not type the key inline in the command, because that is saved in history too. Set it
for this terminal only:

```bash
# bash / zsh
read -rs IYZICO_API_KEY && read -rs IYZICO_SECRET_KEY && export IYZICO_API_KEY IYZICO_SECRET_KEY
pnpm create megastack shop --with worker,roles,payment
```
```powershell
# PowerShell
$env:IYZICO_API_KEY = Read-Host -AsSecureString | ConvertFrom-SecureString -AsPlainText
$env:IYZICO_SECRET_KEY = Read-Host -AsSecureString | ConvertFrom-SecureString -AsPlainText
pnpm create megastack shop --with worker,roles,payment
```

Only keys that start with `sandbox-` are accepted: a live key is refused with a message that names the variable, never its
value. Both keys, or neither. The keys go into the new `.env` (which git ignores) and nowhere else: not on the screen, not
in `.env.example`.

## What every project contains

Every project has this base, whatever you choose.

| Part | What it is |
|---|---|
| `apps/web` | Next.js 16 (App Router, React 19). Pages: sign-up with email confirmation, sign-in, forgot and reset password, and a dashboard with a sidebar and an account menu. The todos page has a form (react-hook-form + a Zod schema, in a dialog) and a table (TanStack Table v9) with server-side paging, sorting and PostgreSQL full-text search, dates shown with their time |
| `apps/api` | Hono + Better Auth: `/api/auth/*`, a REST example at `/api/v1/todos`, and `/health`. Sessions and rate limits live in Redis, so several copies of the API agree |
| `packages/db` | Drizzle ORM + PostgreSQL. **One** database package: the web app and the API call the same queries. Also the migrations folder and the commands for them |
| `packages/contracts` | Zod schemas shared by the web app, the API and the mobile app |
| `packages/ui` | shadcn/ui components on base-ui, with Tailwind CSS |
| `packages/emails` | React Email templates and the SMTP sender |
| `packages/i18n` | The message files. Every sentence a user reads comes from here |
| `packages/typescript-config`, `packages/eslint-config` | Shared settings |
| Tests | `pnpm test`: the shared rules, every database query, the API app. They build their own database from your migrations, so they never touch yours |
| `compose.yaml`, `.env.example` | Local Postgres, Redis and Mailpit, and one documented `.env` for every app |
| `AGENTS.md` | The rules the code follows, and the bug behind each one. AI coding tools read it too |
| `.mcp.json` | Official MCP servers for AI tools: shadcn, Next.js DevTools, Better Auth docs |
| `README.md` | How to run and change **this** project (a shorter, project-specific version of this page) |

**How sign-up works.** The person signs up, an email arrives with a confirmation link, and sign-in is refused until the
address is confirmed. After the click they are signed in automatically. Passwords need 8 characters or more. A password
reset signs out every other session. The reset and confirmation emails are sent in the background and not awaited, so an
unknown address answers as fast as a known one (nobody can learn which addresses have an account).

**Rate limits** (stored in Redis, so they hold across API copies): sign-up 5 per 10 minutes per address, sign-in 10 per
minute. A limited request answers 429.

**Pinned versions.** Versions in the template are fixed and tested together, not "latest at install time":
Next.js 16.4, React 19.3, Hono 4.13, Better Auth 1.7, Drizzle ORM 0.45, Zod 4.6, TanStack Table 9.3, Expo SDK 58,
TypeScript 7.0, Turborepo 2.11, pnpm 12, Playwright 1.66.

The project tree (a folder in brackets exists only with that feature):

```
my-app/
  apps/
    web/         Next.js: the pages (and e2e/, browser tests)
    api/         Hono + Better Auth: the HTTP API
    worker/      BullMQ worker                      (worker)
    mobile/      Expo app                           (mobile)
  packages/
    db/          Drizzle schema, migrations, shared queries
    contracts/   Zod schemas shared by every app
    queue/       Job names, payload schemas         (worker)
    payments/    The iyzico client                  (payment)
    i18n/        Message files, one JSON per language
    emails/      Email templates and the sender
    ui/          shadcn components
    typescript-config/  eslint-config/
  deploy/        entrypoint.mjs, release.mjs        (docker)
  .github/       workflows/release.yml              (docker)
  scripts/       first-run.mjs and its tests
  Dockerfile                                        (docker)
  compose.yaml   Local Postgres, Redis, Mailpit (and RustFS with uploads)
  .env.example   Every setting, explained
  AGENTS.md      The rules the code follows, and the bug behind each one
  .mcp.json      MCP servers for AI tools
  .claude/       Turns on Expo's Claude Code plugin (skills + Expo MCP)  (mobile)
  README.md      How to run and change this project
```

## The optional features, one by one

Each feature is a real part of the template that is removed when you do not choose it. Switching a feature off removes its
files, its dependencies, its settings, its words in every language, and its tests.

| Feature | Name for `--with` | One line |
|---|---|---|
| Roles and admin | `roles` | Admin plugin, a Users page, permissions in the API and the pages |
| Social sign-in and email codes | `social` | A Google button, and 6-digit codes by email instead of a link |
| Languages and RTL | `i18n` | English, Arabic, Turkish, right-to-left layout |
| Background worker | `worker` | A BullMQ worker in its own process |
| File uploads | `uploads` | Direct browser-to-storage uploads, WebP copies |
| Docker deploy | `docker` | One Dockerfile, a release script, a GitHub workflow |
| Mobile app | `mobile` | An Expo app with a native tab bar |
| Product search | `search` | Suggestions while typing, typo tolerance, ranked full-text search |
| Demo site | `demo` | A copy of the app that resets itself every hour; visitors get a 60-minute sign-in by email |
| Card payments | `payment` | A public shop that takes a card through iyzico's sandbox |
| Browser tests | `e2e` | Playwright tests that use the real app in a browser |

### Roles and admin (`roles`)

- **What you get:** Better Auth's admin plugin; a **Users** page in the dashboard (sortable, searched by name or email)
  where an admin changes someone's role; a 403 page ("You do not have access to this page"); a `make-admin` command; a
  permission check for API routes (`requirePermission`) and for pages (`requirePagePermission`).
- **Roles are code, not database rows.** They live in `packages/contracts/src/rbac.ts`: `admin` (everything the admin
  plugin offers) and `user` (the default every sign-up gets). Changing a permission is a deploy, not a database edit. Add
  your own resources next to the built-in ones.
- **First admin:** sign up, then `pnpm --filter @workspace/db make-admin you@example.com`, then sign out and in.
- **Good to know:** the web decides what to show from the same definition the API enforces, so a hidden button is never the
  only protection: the API refuses a forbidden request with 403 on its own.

### Social sign-in and email codes (`social`)

- **What you get:** a Google sign-in button (it appears **only when** `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are
  both set), and **6-digit codes by email** instead of a confirmation link. The code is typed into a cell-per-digit input
  (web and phone) that confirms on the last digit.
- **Security rules built in:** a code is burned after 3 wrong tries; sending codes is limited per address (5 per 10
  minutes), while guessing is limited per code (so one office or mobile network cannot lock everyone out); sign-in **by**
  code and the code-based password reset are switched off (they would create password-less accounts and skip the wait
  between sends).
- **Without this feature** the email carries a link instead, and sign-up shows "check your email".

### Languages and RTL (`i18n`)

- **What you get:** next-intl with **English, Arabic and Turkish**; `/ar/...` and `/tr/...` addresses (English has no
  prefix); a language switcher; right-to-left layout for Arabic; the Cairo font for Arabic; Arabic digits and plural forms
  handled correctly (Arabic has six plural forms).
- **Every sentence a user reads comes from `packages/i18n`.** `pnpm test` runs `packages/i18n/check-messages.mjs`: every
  language must have exactly the keys English has and the same `{placeholders}` in each message, so a missing translation
  fails the test instead of showing a blank. The type system checks it too: a missing key is a type error.
- **Time zone:** dates and times are shown in `Europe/Istanbul` time. Change `timeZone` in `packages/i18n/src/config.ts`.
- **With `mobile`** the phone app is also in Arabic, fully right-to-left after a restart (a development build, not Expo
  Go), with Cairo; other languages use Roboto.
- **Without this feature** the `[locale]` folder is flattened (`app/[locale]/*` moves to `app/*`), and only English remains.
- **Known issue:** switching language in development shows a red "1 Issue" badge: `next-themes` renders an inline script
  that React 19 warns about when the layout remounts. Development only and harmless.
- **Not reviewed by a native speaker yet:** the Turkish and Arabic texts of the newest features (demo, payment) were written
  by the maintainers' tools and want a native reader.

### Background worker (`worker`)

- **What you get:** a BullMQ worker in its **own process** (`apps/worker`), a `packages/queue` package with typed jobs (each
  payload is parsed with the same Zod schema the producer used), and an example job (a todo was created).
- **Why a separate process:** CPU-heavy work (image resizing) never runs inside the API, where it would block every request.
- **Other features add jobs to it:** WebP copies (`uploads`), the hourly reset (`demo`), the one-minute payment sweep and the
  refund sender (`payment`).
- **Needs Redis.** `pnpm dev` starts the worker with the web app and the API.

### File uploads (`uploads`)

- **What you get:** direct browser-to-storage uploads with signed addresses (the file never passes through your server),
  any S3-compatible service (RustFS locally, from `compose.yaml`), a **Files** page, and WebP copies made by the worker.
  Uses `better-upload`.
- **Two folders in the bucket:** `uploads/*` (the originals, private) and `images/*` (the generated copies, readable by
  anyone). The local `storage-init` job makes the bucket, that read policy and the CORS rules.
- **Settings:** `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `MEDIA_BASE_URL` (the public
  address of the bucket). In production, point them at any S3-compatible service and nothing else changes.
- **The browser talks to storage directly**, so `S3_ENDPOINT` and `MEDIA_BASE_URL` must be addresses **your browser** can
  open. `localhost` means "the computer running the browser".

### Docker deploy (`docker`)

- **What you get:** one `Dockerfile` with an image per app (`web`, `api`, `worker`), `deploy/entrypoint.mjs`,
  `deploy/release.mjs` (`pnpm release`), and a GitHub workflow that builds and pushes the images on every push to `main`.
  The project's `deploy/README.md` explains every file and walks through a first deploy. A summary is in
  [Deploying](#deploying).

### Mobile app (`mobile`)

- **What you get:** an Expo (React Native) app with Expo Router: sign-up, sign-in, then the phone's own bottom tab bar
  (`NativeTabs`) with the same todos through the API (TanStack Query) and a Settings tab drawn with `@expo/ui` (SwiftUI on
  iPhone, Jetpack Compose on Android). Forms use react-hook-form with the shared Zod schemas. Its words come from
  `packages/i18n`, the same files the web app reads.
- **Run it:** `pnpm dev` (the API must be running), then `pnpm --filter ./apps/mobile start` and press `a` (Android) or `i`
  (iPhone), or scan the code with Expo Go.
- **Finding the API:** in development the app uses the computer that runs Metro. A real build needs `EXPO_PUBLIC_API_URL`.
- **Fonts:** text goes through `Txt` in `src/components/ui.tsx`. Use its `bold` prop, not `fontWeight`: Android ignores
  `fontWeight` with a custom font.
- **With `i18n`:** Arabic mirrors the whole app after the app is closed and opened again (the app says so). Expo Go cannot
  show it: use a development build (`pnpm --filter ./apps/mobile ios` with Xcode, or `... android`).
- **Android in Expo Go needs Expo Go 58.0.6 or newer** (an older one shows a red "Can't find ViewManager" screen).
- **Android emulator with a development build:** run `adb reverse tcp:3001 tcp:3001` (again after every restart of adb).
- **Before a store build:** replace `ios.bundleIdentifier` and `android.package` in `apps/mobile/app.json` with your own.
- **Tested on:** the iPhone simulator (iOS 27) in Expo Go and in a development build, an iPhone in Expo Go, and the Android
  emulator (Android 17) in Expo Go and in a development build, Arabic right-to-left included. **Not tested** on a real
  Android phone (the Arabic keyboard and haptics).
- `.claude/settings.json` turns on Expo's official Claude Code plugin (skills for Expo Router, Expo UI and more, and the
  Expo MCP server; run `/mcp` once to sign in to Expo).

### Product search (`search`)

- **What you get:** a **Products** page with suggestions while you type: ranked PostgreSQL full-text search (weighted
  fields, GIN indexes) that also takes half words, parts of a code and, with `pg_trgm`, typos. Arabic spelling variants and
  digits, and the Turkish letters ı İ ş ğ ö ç ü, are folded. The API answers the same search at `/api/v1/products`, and
  with `mobile` the phone app has it on a Products tab.
- **Try it:** `pnpm --filter @workspace/db seed-products` loads 16 sample products. Then search "keyb" (half word),
  "chargers" (another form), a part of a product code, or "hedphones" (a typo).
- **The first migration is special:** with `search`, the project's first migration turns `pg_trgm` on before any table needs
  it (that is the one migration `drizzle-kit` cannot write). `pg_trgm` is a *trusted* extension on PostgreSQL 13+, so the
  database owner may create it, even on a server that is not yours.
- Details and what to know before changing it: the project's `AGENTS.md`.

### Demo site (`demo`)

A copy of the app that puts itself back to the start every hour, so people can try it and break nothing. Nobody signs
up: a visitor types their email on the sign-up page (web or phone) and gets a sign-in that works for 60 minutes.

1. Make a database whose name **ends in `_demo`** and point `DATABASE_URL` at it.
2. Set `DEMO_SITE=true` and a password (8 characters or more) for each shared login: `DEMO_USER_PASSWORD`, and with `roles`
   `DEMO_ADMIN_PASSWORD`. Set `DEMO_OWNER_EMAIL` if you want an email when a visitor asks for a sign-in.
3. `pnpm db:migrate`, then `pnpm --filter @workspace/api demo-logins` makes the logins (`demo-user@example.com`, and
   `demo-admin@example.com` with `roles`). Start the apps as usual.

What it does:

- **Two locks, both must be open.** The reset runs only when `DEMO_SITE` is exactly `true` **and** the database name ends
  in `_demo`. On any other database it does nothing, so a wrong setting cannot wipe real data.
- **Everything goes except the sign-in tables** (`user`, `session`, `account`, `verification`). A table you add later is
  emptied too. Then `seedDemo()` (`packages/db/src/demo.ts`) puts the sample data back (a few todos; with `search` the 16
  products). Everybody is signed out. Visitor accounts older than 60 minutes are removed; with `uploads`, the demo
  accounts' files are deleted from storage.
- **Visitor sign-ins:** `POST /api/v1/demo/accounts` makes a user (and with `roles` an admin) with invented addresses
  (`…@visitor.example.com`) and mails them to the visitor, whose own address is not stored. Limits: 5 requests per IP an
  hour, 3 per email address a day, 50 a day in all (`apps/api/src/routes/demo.ts`). After 60 minutes
  (`DEMO_ACCOUNT_MINUTES`) the worker signs the account out and removes its password; the account itself goes at the
  next reset.
- **Demo accounts are locked:** their password, email and account cannot be changed or deleted, their sessions cannot be
  listed or ended, no email is sent to them, and **sign-up is closed** (the API answers 403 `DEMO_SITE`).
- **With `roles`, a demo admin** can only change a role and ban or unban: never a shared login, and a visitor's admin only
  their own two accounts. **With `social`,** Google sign-in is off.
- **Not for search engines:** every page says `noindex`.
- **A "demo" banner** on every page, and while the reset runs the pages say "Back in a minute" and reload by themselves.
- The worker does the reset: when it starts, then every hour (a Redis key lets one worker do it and stops a restart right
  after a reset from wiping twice). Set the same `DEMO_SITE` on the web, the API and the worker; the web needs Redis too.
- **Known limits:** the wipe is one transaction but the sample data is a second step, so if that fails the demo stays
  empty until the next reset (the worker log says so).

### Card payments (`payment`)

A **public shop** that takes a card through [iyzico](https://www.iyzico.com)'s **sandbox** (test money only). It is a
starting point and a reference for how the money moves safely, **not a finished shop**.

**What the customer sees.** `/shop` (anyone can look; an account is needed to buy, because an order belongs to one),
`/orders` and `/orders/<number>` for their own orders, all outside the dashboard with their own top bar. They pick
quantities, fill in their delivery details, type a card into **our own card form** (it recognises the brand and flips to the
CVC side), go through the bank's **3D Secure** page, and land on an order page that updates itself.

**What staff see.** A **Sales** page in the dashboard (every order, and a whole refund) and a **Dashboard** link in the
shop's account menu. Staff need the `admin` role (`pnpm --filter @workspace/db make-admin you@example.com`).

**Sellable things.** `DEMO_ITEMS` in `packages/contracts/src/order.ts` is a list of three example items **that you replace**.
The prices live there and **nowhere else**: the API prices every order, and any number the browser sends is ignored. The
package is not only for shops: the "item" can be a plan, a booking, a ticket, anything with an id and a price.

**The rules it follows** (each one has tests):

| Rule | Why |
|---|---|
| Our own card form, **never iyzico's hosted payment page** | iyzico's page has no Arabic. The form is in English, Arabic and Turkish |
| The customer is **never asked for an identity number** | iyzico's API wants the field, so the server sends a fixed test value |
| **The server sets every price** | A browser can send any number; only the server's list counts |
| Card numbers pass through your server and are **never stored or logged** | Nothing writes a request body on the pay route. A test checks the database holds no card number |
| **The webhook only asks iyzico** | `POST /api/v1/payments/iyzico/webhook` believes nothing in the message. A forged notice can only make the server ask iyzico what became of a payment |
| Money moves only for an order that is being paid, under a lock | Two clicks or two tabs can never take the money twice |
| A reply of "success" on a lookup is **not** "paid" | Only the payment status `SUCCESS` counts |
| No answer from iyzico never expires or refunds anything | It is "unknown", not "failed" |
| Every request that moves money must say `{ "confirm": true }` as JSON | Another site's form cannot send that together with your cookie |
| Card tries are slowed per user | Stops card guessing |
| Refusals are explained in plain words | Not enough money, card expired, wrong security code, online use closed, ask the bank, the bank's check failed. Lost, stolen and fraud stay general on purpose |
| **Whole refunds only**, by an admin (`order:refund`) | Each refund is recorded in the same transaction as the change that owes it, marked "check" before it is sent, and never sent twice |

**The worker's minute.** Every minute the worker asks iyzico about payments whose answer never came (a customer who paid at
the bank and never came back is still charged, once), expires an order nobody paid after 30 minutes, and sends the refunds
still owed. iyzico has no webhook for refunds: a refund is sent at once and, if iyzico does not answer, the worker asks
iyzico's report after 30 minutes and sends it again only when iyzico does not list it. The order page says so meanwhile.

**Keys.** Put your iyzico **sandbox** keys in `.env` (`IYZICO_API_KEY`, `IYZICO_SECRET_KEY`; both start with `sandbox-`),
from iyzico's sandbox merchant panel. Without them everything runs and paying says the keys are missing. Only the API and the
worker read them. `IYZICO_BASE_URL` is empty by default, which means the sandbox, so a forgotten line can never move real
money. **Never put live keys here.**

**Test cards.** Any future expiry date, any 3-digit security code, and the SMS code `283126` on the bank page:

| Card | What happens |
|---|---|
| `5528790000000008` or `5400360000000003` | pays |
| `4111111111111129` | refused: not enough money |
| `4124111111111116` | refused: wrong security code |
| `4131111111111117` | the bank's check fails, nothing is charged |

iyzico refuses a buyer whose email ends in `.test`: sign up with another address.

**The webhook.** You do not need it to try the shop: an order that is still waiting asks the API every 4 seconds (for about 4 minutes, then the page stops asking) and the worker asks iyzico every minute.
For a deployed site, register `POST {API_URL}/api/v1/payments/iyzico/webhook` in iyzico's panel (Settings, Merchant Settings,
Merchant Notifications) so a closed browser tab still settles at once. It needs a public https address, so it can never
work from a laptop.

**PCI DSS.** Because the card form is ours, card numbers pass through **your server**. This code never stores or logs them,
but a real shop must meet PCI DSS before it takes real money. Say so to your client up front.

**Tests.** `packages/payments/test`, `packages/db/test/{orders,payments,refunds}.test.ts`, and `apps/api/test/orders.test.ts`
run against a **fake iyzico** (no internet, no keys): signed requests, prices set by the server, a card refused, no answer
from iyzico, money taken for another order, a refund sent once.
`pnpm --filter @workspace/payments try-sandbox` talks to the real sandbox from the command line (see the top of
`packages/payments/scripts/try-sandbox.ts`).

**Not included** (add them when your shop needs them): instalments, saved cards, part refunds, returns, shipping steps, order
emails, discount codes, stock, VAT, a cart, and the phone app.

**Not verified by the maintainers:** iyzico calling the webhook itself (it needs a public address).

### Browser tests (`e2e`)

`pnpm test` never opens a browser. The browser tests do: a robot uses the real app the way a person does, with
[Playwright](https://playwright.dev).

```bash
pnpm first-run                                                  # Docker services up, migrations (once)
pnpm --filter @workspace/web exec playwright install chromium   # a browser for the tests (once)
pnpm test:e2e
```

Already have Chrome? Skip the download and set `E2E_CHROME=1`: Git Bash `E2E_CHROME=1 pnpm test:e2e`, PowerShell
`$env:E2E_CHROME=1; pnpm test:e2e`.

**What it checks** (3 tests, plus 4 for the shop when `payment` is on):

1. A new person signs up through the real page, reads the real email (from Mailpit), confirms, and lands signed in.
2. A todo that is added shows in the list and is still there after a reload (so it really reached the database).
3. Signed out, `/dashboard` asks to sign in and comes back after; a wrong password shows the error; sign out works.
4. (`payment`) Anyone can look at the shop, buying needs an account, and "Sign in to buy" and `/orders` send you to sign in.
5. (`payment`) The Pay button's total follows the quantities.
6. (`payment`) A normal customer cannot open Sales.
7. (`payment`) A customer can open their orders page.

The shop tests never pay, so **no iyzico keys are needed**.

**How it behaves:**

- It starts `pnpm dev` itself, unless the app is already running on port 3000.
- Each run makes a **new account** in your local database (`e2e-<time>@example.com`, a random password).
- The app allows **5 new accounts in 10 minutes** from one address, so running the tests many times in a row fails at
  sign-up until the window has passed. The error message says so.
- It finds things the way a person (or a screen reader) does: by role, label and visible text, never by class name. That is
  also why it found real accessibility problems in this template once: links drawn as buttons.
- The tests look for the **English** texts. Keep English as the first language, or change the texts in `apps/web/e2e`.
  `DEMO_SITE` must be `false`, because the demo site closes sign-up.
- Failed tests leave traces in `apps/web/node_modules/.cache/playwright` (not inside the app's own folders: `next dev` reads
  every file there for CSS class names, and text from a snapshot can break the stylesheet). Open one with
  `pnpm --filter @workspace/web exec playwright show-trace <folder>/trace.zip`.
- **Mail server somewhere else?** The tests read the confirmation email from Mailpit's web API. Set `E2E_MAILPIT_URL` to its
  address (for example `https://mailpit.home.lan`). It must be a Mailpit: a real mail provider gives the tests no way to
  read the email.
- Optional: `E2E_EMAIL` and `E2E_PASSWORD` choose the account instead of a random one.

## Settings reference (`.env`)

Every app reads **one** file, `.env` at the project root. `pnpm first-run` makes it from `.env.example` with a new random
`BETTER_AUTH_SECRET`; the generator does the same. `.env` is ignored by git. With Infisical, `pnpm dev:infisical` runs the
apps with its values, and they win over this file.

| Setting | Needed | Default in `.env.example` | What it is |
|---|---|---|---|
| `DATABASE_URL` | always | `postgresql://postgres:postgres@127.0.0.1:5432/<name>` | PostgreSQL. The tests also use `<database>_test` and `<database>_api_test` on the same server |
| `REDIS_URL` | always | `redis://127.0.0.1:6379` | Sessions, rate limits, queues. Add a database number (`/2`) to give a project its own |
| `BETTER_AUTH_SECRET` | always | a random value | 32+ random characters. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `API_URL` | always | `http://localhost:3001` | The API's public address |
| `WEB_URL` | always | `http://localhost:3000` | The web app's public address (also the trusted origin) |
| `NEXT_PUBLIC_API_URL` | always | `http://localhost:3001` | The address the **browser** uses for the API (fixed when the web image is built) |
| `API_INTERNAL_URL` | always | `http://localhost:3001` | The address the web **server** uses for the API (in Docker: the API's service name) |
| `PORT` | no | `3001` | The API's port |
| `TRUST_PROXY` | no | `false` | `true` only when a reverse proxy you control sits in front of the API, so `X-Forwarded-For` is believed |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | always | `127.0.0.1`, `1025`, `false` | The mail server (Mailpit locally) |
| `SMTP_FROM` | always | `"<Name> <no-reply@example.com>"` | The sender |
| `SMTP_USER`, `SMTP_PASS` | no | not in the file | A login for the mail server. Not in `.env.example`; add them when your mail server needs a login |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `social` | empty | A provider switches on only when its pair is set |
| `DEMO_SITE`, `DEMO_USER_PASSWORD`, `DEMO_ADMIN_PASSWORD`, `DEMO_OWNER_EMAIL` | `demo` | `false`, empty | See [Demo site](#demo-site-demo) |
| `IYZICO_API_KEY`, `IYZICO_SECRET_KEY` | `payment` | empty | iyzico **sandbox** keys (`sandbox-...`) |
| `IYZICO_BASE_URL` | no | empty | Another iyzico address. Empty means the sandbox. Never a live address |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | `uploads` | RustFS from `compose.yaml` | Any S3-compatible storage |
| `MEDIA_BASE_URL` | `uploads` | `http://127.0.0.1:9000/media` | The public address of the bucket |
| `EXPO_PUBLIC_API_URL` | `mobile` (a real build) | none | Where a built phone app finds the API |
| `POSTGRES_PORT`, `REDIS_PORT`, `MAILPIT_SMTP_PORT`, `MAILPIT_UI_PORT`, `S3_PORT`, `S3_CONSOLE_PORT` | no | `5432`, `6379`, `1025`, `8025`, `9000`, `9001` | Docker Compose reads these to move a port that is taken. Use the same port in the matching address |
| `E2E_CHROME`, `E2E_MAILPIT_URL`, `E2E_EMAIL`, `E2E_PASSWORD` | `e2e` | none | See [Browser tests](#browser-tests-e2e) |

A bad value stops the API at start with a list of what is wrong, naming the setting and never its value. The web
container refuses to start while `DATABASE_URL`, `WEB_URL` and the other settings it needs are missing.

## Commands inside the project

| Command | What it does |
|---|---|
| `pnpm first-run` | One command for a fresh project or clone: makes `.env` (with its own secret), checks Node and Docker, starts the Docker services, writes the first migration if none creates the tables, applies migrations. Only with a **local** database; safe to run again; never changes an existing `.env` |
| `pnpm dev` | Starts the web app, the API and (with `worker`) the worker |
| `pnpm dev:infisical` | The same, with settings injected by Infisical |
| `pnpm build` | Builds every app |
| `pnpm check-types`, `pnpm lint`, `pnpm format` | Checks and formats every package |
| `pnpm test` | The project's tests (see [Tests](#tests)) |
| `pnpm test:e2e` | The browser tests (`e2e`) |
| `pnpm db:generate` | Writes a migration from `packages/db/src/schema`. **Commit** `packages/db/drizzle` |
| `pnpm db:migrate` | Applies migrations to the database in `DATABASE_URL` |
| `pnpm db:studio` | A browser for your database |
| `pnpm auth:generate` | Rewrites the auth tables after you change Better Auth plugins |
| `pnpm --filter @workspace/db make-admin you@example.com` | Makes that account an admin (`roles`) |
| `pnpm --filter @workspace/db seed-products` | Loads the 16 sample products (`search`) |
| `pnpm --filter @workspace/api demo-logins` | Makes the demo site's shared logins (`demo`) |
| `pnpm --filter @workspace/payments try-sandbox` | Talks to iyzico's sandbox from the command line (`payment`) |
| `pnpm --filter ./apps/mobile start` | Starts the mobile app (`mobile`) |
| `pnpm release` | Builds, pushes and deploys the Docker images (`docker`) |

The created project has its own `README.md` and `AGENTS.md`. Read them: they explain where things are and which decisions
you should not undo by accident. If a port is taken on your machine, `first-run` says which setting to change, for example
`POSTGRES_PORT=15432 REDIS_PORT=16379 docker compose up -d` and the same ports in `.env`.

## Tests

Every project comes with tests, and a new feature gets its test **first**: write it, watch it fail, then make it pass. A test
that has never failed may not be able to.

| Where | What it checks | Needs |
|---|---|---|
| `packages/contracts/test` | The shared rules: a title, a sign-up, Arabic digits, roles, money | nothing |
| `packages/db/test` | Every query: who sees what, pages, sorting, search | Postgres |
| `apps/api/test` | The API app itself (`/health`, and that every route asks for a sign-in), called directly with no port | Postgres, Redis |
| `scripts/first-run.test.mjs` | The rules of `pnpm first-run`: only a local database, a new secret, a taken port | nothing |
| `scripts/deploy.test.mjs` (`docker`) | The GitHub workflow and `deploy/release.mjs` agree on the apps and the registry | nothing |
| `packages/contracts/test/demo.test.ts`, `packages/db/test/demo.test.ts`, `apps/api/test/demo.test.ts` (`demo`) | Both locks, what the reset keeps and removes, sign-up closed, shared logins locked | Postgres, Redis |
| `packages/payments/test`, `packages/db/test/{orders,payments,refunds}.test.ts`, `apps/api/test/orders.test.ts` (`payment`) | Paying and refunding against a **fake** iyzico | Postgres, Redis |
| `packages/i18n/check-messages.mjs` (`i18n`) | Every language file has exactly the keys English has, and the same `{placeholders}` in each message | nothing |
| `apps/mobile/test` (`mobile` + `i18n`) | What the phone's `t()` writes, plurals in every language | nothing |
| `apps/web/e2e` (`e2e`) | The real app in a browser: `pnpm test:e2e` | the app, Postgres, Redis, Mailpit, a browser |

**The tests never touch your data.** The database tests run in `<database>_test` and the API tests in
`<database>_api_test`. Both are **dropped and built again from your migrations on every run** (which also proves the
migrations work on an empty database), on the same server `DATABASE_URL` points to. A helper refuses to run against any
database whose name does not end in `_test`. The tests need permission to create databases on that server, and `DROP DATABASE
... WITH (FORCE)` disconnects anyone who is connected to those two. The API tests write a few keys, with your project's prefix,
to the Redis in `REDIS_URL`; they do not clear it.

One test file: `pnpm --filter @workspace/db test test/todos.test.ts`. Each database test makes its **own** person, and a test
never counts "all" the rows (the files share one database).

## Several computers, and services that are not on your computer

A common setup: one computer runs everything in Docker (`pnpm first-run`), and another computer works against a home server
(for example Postgres, Redis, Mailpit and S3 storage running in Dokploy). Everything the apps need is an address in `.env`, so
this works. A few rules differ.

**1. `pnpm first-run` will not run against a database that is not on this computer.** It starts Docker and changes tables,
and it only does that on `localhost`, `127.0.0.1` or `[::1]`. When `DATABASE_URL` points anywhere else it stops before doing
anything and says so. Do the steps by hand instead:

```bash
cp .env.example .env              # then edit it (the table below), and give it its own BETTER_AUTH_SECRET
pnpm db:generate                  # ONLY on the very first computer, once: commit packages/db/drizzle
pnpm db:migrate                   # on every computer, after every git pull
pnpm dev
```

The migrations are in git (`packages/db/drizzle`), so a second computer never runs `db:generate`: it pulls and migrates.
Create the empty database on the server first (`create database myapp`); the migration makes the tables, not the database.

**2. What to put in `.env`:**

| Service | Settings |
|---|---|
| PostgreSQL | `DATABASE_URL=postgresql://user:password@host:5432/myapp` |
| Redis | `REDIS_URL=redis://host:6379/2`. **Give each project its own database number.** Queue names (`todo`, ...) have no project prefix, so two projects on the same Redis database would pick up each other's jobs. Sign-in data is prefixed with the project's name, the queues are not |
| Mail | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_FROM`, and `SMTP_USER` / `SMTP_PASS` if it needs a login |
| Storage (`uploads`) | `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `MEDIA_BASE_URL`. **Both addresses must be ones your browser can open**, because uploads go from the browser straight to storage |

**3. The server must let the tests work.** `pnpm test` creates and drops `myapp_test` and `myapp_api_test`, so the database
user needs the `CREATEDB` permission. With `search`, the first migration creates `pg_trgm`, which the database owner may do on
PostgreSQL 13 or newer.

**4. The bucket has to be ready.** On your own computer the `storage-init` job in `compose.yaml` makes the bucket, lets anyone
read `images/*` (the generated copies) but not `uploads/*` (the originals), and lets the browser upload from another origin
(CORS: `GET`, `PUT`, `HEAD`). On another server, do the same once: read that job in `compose.yaml` for the exact commands.

**5. Browser tests with a Mailpit on another machine:** `E2E_MAILPIT_URL=https://mailpit.home.lan pnpm test:e2e`. The app
itself still starts on this computer, so `localhost:3000` and `3001` are used.

**6. A phone has to reach your API.** `localhost` on a phone is the phone. In development the mobile app finds the computer
that runs Metro by itself; a real build needs `EXPO_PUBLIC_API_URL`.

**7. The Docker ports are open to your network.** `compose.yaml` publishes Postgres, Redis and Mailpit on **every** network
interface of your computer (Docker's normal behaviour), with the password `postgres`. That is on purpose: another computer or a
phone on your home network can reach them. On a public or shared network, limit them to this computer by writing
`"127.0.0.1:5432:5432"` instead of `"${POSTGRES_PORT:-5432}:5432"` (and the same for Redis and Mailpit). The development
servers (`pnpm dev`) also listen on every interface. These are development settings: never expose them to the internet.

**Moving between computers.** What does *not* travel through git: the secrets in `.env`; the rows in a local database (a new
computer starts empty and the tables come back from `packages/db/drizzle`, so commit that folder after every
`pnpm db:generate`); files in local storage; and what an AI coding tool remembered (`AGENTS.md` is the shared memory: write a
decision there and the next computer knows it too).

## Deploying

With `docker`, one `Dockerfile` builds an image per app:

```bash
docker build --target web --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t myapp-web .
docker build --target api -t myapp-api .
docker build --target worker -t myapp-worker .
```

- **Settings are not inside the images.** Everything in `.env.example` is given to a container when it runs. The one
  exception is `NEXT_PUBLIC_API_URL`: the browser's JavaScript carries it, so it is fixed when the web image is built.
- **`deploy/entrypoint.mjs`** is the first thing every container runs: `--require=A,B` stops with `missing environment
  variables: A` (names, never values), `--migrate` applies new migrations under a Postgres advisory lock (two containers
  starting together never both migrate), and the app is started so that `docker stop` lets it finish its work. Only the API
  migrates, so **deploy the API first**.
- **Commit your migrations first.** The API image carries `packages/db/drizzle`.
- **`pnpm release`** builds the images on your machine, tags each with the git commit and `:latest`, pushes them to your
  registry (`REGISTRY=ghcr.io/you`), and then `POST`s your host's deploy webhooks (`DEPLOY_HOOK_WEB`, `DEPLOY_HOOK_API`, ...
  which Dokploy, Coolify, Render and most hosts give each app). It refuses to run with uncommitted changes. To roll back,
  point the app at an older commit tag.
- **`.github/workflows/release.yml`** does the same on GitHub's machines on every push to `main`, once the repository has the
  variable `NEXT_PUBLIC_API_URL` (until then each run is skipped). It pushes to `ghcr.io/<your GitHub name>`. Your host must
  be allowed to pull them (a registry login with a token that has only `read:packages`, or a public package).
- **A first deploy:** create a Postgres and a Redis on your host; `pnpm db:generate` and commit; `pnpm release`; create one app
  per image and give each the settings from `.env.example` with production values (a **new** `BETTER_AUTH_SECRET`, `WEB_URL`
  and `API_URL` as your public addresses, `API_INTERNAL_URL` as the API's address inside the host's network, `TRUST_PROXY=true`
  only behind a proxy you control); start the API first, then the others.

The project's `deploy/README.md` walks through every file.

## Security notes

- **Secrets:** `.env` is git-ignored. Every new project gets its **own** random `BETTER_AUTH_SECRET` (the example's placeholder
  is public on GitHub). Payment keys go into `.env` only and are never printed.
- **Rate limits** on sign-up (5 per 10 minutes), sign-in (10 per minute), and, with `social`, codes by email.
- **No account enumeration:** reset and confirmation emails are not awaited, so known and unknown addresses answer alike.
- **Permissions in the API**, not only in the UI: a forbidden request gets 403 whatever the page shows.
- **Payments:** read the table in [Card payments](#card-payments-payment). It is sandbox only and PCI DSS is yours to meet.
- **The demo's two locks** make it impossible to wipe a database by a wrong setting.
- **`compose.yaml` is for development.** Its passwords are public, and its ports are open to your network (see
  [above](#several-computers-and-services-that-are-not-on-your-computer)).
- **`TRUST_PROXY=true` only behind a proxy you control**, otherwise anyone can pretend to be any address and skip the rate
  limits.

## How the generator works

Most generators assemble a project from pieces. This one does the opposite:

1. `templates/full` is **one complete, runnable monorepo with every feature switched on**. It is developed and tested like any
   normal project.
2. The generator copies it and **removes** what you did not choose. So every project it creates is a subset of something that
   already ran.

Removing happens in four ways, all driven by `src/manifest.ts`:

| Tool | Example |
|---|---|
| Delete whole files and folders | `apps/worker` when `worker` is off. A file two features need (the `Empty` component) goes only when **every** feature that lists it is off |
| Delete keys from JSON files | the `sharp` dependency when `uploads` is off. A key goes when **every** feature that lists it is off. A feature's words leave **every** language file |
| Move a folder's contents | `app/[locale]/*` moves up to `app/*` when `i18n` is off |
| Cut marked lines out of shared files | see below |

Lines that belong to a feature but live in a shared file sit between markers:

```ts
import { todos } from "./routes/todos"
// @feature roles
import { admin } from "./routes/admin"
// @end
```

The marker lines are always removed; the lines between them stay only when the feature is on. `// @feature !roles` keeps its
lines only when the feature is **off**. Markers nest. The same markers work as `# ...`, `/* ... */`, `{/* ... */}` in JSX and
`<!-- ... -->` in Markdown. A marker must be alone on its line, and an unknown or unclosed marker stops the generator with
the file and line.

In order: JSON keys, whole files and folders (every manifest entry is checked to exist first, so a stale manifest is caught),
moved folders, then the markers and placeholders in every text file. `megastack` becomes your project name, `@workspace/`
your scope, `com.example.megastack` a valid app id. `_gitignore` becomes `.gitignore`. `.env.example` is copied to `.env` with
a new `BETTER_AUTH_SECRET` (and your payment keys, if you gave them). Then `pnpm install --no-frozen-lockfile` (the lockfile
still lists the removed packages, so pnpm trims it) and `git init` run.

Never copied from the template: `node_modules`, `.next`, `.turbo`, `.expo`, `dist`, `.env`, `next-env.d.ts`, the migrations
folder (`packages/db/drizzle`: those belong to the computer that made them) and the native `ios` / `android` folders Expo
builds. One thing is renamed instead of removed: with `search`, `packages/db/search-migration` becomes the project's
`packages/db/drizzle`, so the first migration turns on `pg_trgm` before any table needs it.

## Working on create-megastack itself

```bash
git clone https://github.com/megastacklabs/megastack.git
cd megastack
pnpm install
```

| Path | What it is |
|---|---|
| `src/index.ts` | The command: options, questions, copy, remove, replace |
| `src/manifest.ts` | What each feature owns. Data only |
| `src/strip.ts` | The marker remover |
| `templates/full/` | The template: a real monorepo you can run |
| `scripts/` | The tests (below) |

Node runs the TypeScript sources directly, so you do not need to build while developing:

```bash
node src/index.ts out/try-it --with roles,i18n --no-git      # out/ is ignored by git
```

### The tests of the generator

| Command | What it proves | Needs |
|---|---|---|
| `pnpm check` | `check-strip`: the marker remover (nesting, `!feature`, every comment style, broken markers refused). `check-digits`: the Arabic-digits helper. `check-keys`: a project made **without** a feature holds no trace of it (a leftover-words guard, for payments and for browser tests), the right files and settings exist with it, the shop test only with both `payment` and `e2e`. `check-iyzico-keys`: the payment keys land in the new `.env` only, never on screen or in `.env.example`; no keys means a project that says so; live-looking keys or half a pair are refused with nothing left behind; PCI DSS is said up front | Node (it generates a few projects without installing) |
| `pnpm build` | `tsc` compiles `src/` to `dist/` | Node |
| `pnpm matrix` | Generates **fourteen feature combinations** into `out/` and runs install, type check, lint and the web build on each (`minimal`, `full`, `roles`, `social`, `i18n`, `worker`, `uploads`, `docker`, `search`, `demo`, `payment`, `mobile-app`, `browser`, `browser-pay`). `pnpm matrix roles mobile` runs only those. Logs go to `out/<name>.log` | internet, a few minutes per combination |
| `pnpm matrix --tests` | Also runs each project's own `pnpm first-run` and `pnpm test`, then removes the Docker services. Ports 5432, 6379, 1025, 8025 (and with `uploads` 9000 and 9001) must be free. **Never run two matrices at once** | Docker |
| `pnpm matrix --e2e` | Implies `--tests`, and also runs the browser tests in the combinations that have them (`browser`, `browser-pay`, `full`). It needs Chrome (`E2E_CHROME=1`) or a downloaded browser, and starts each project's app on ports 3000 and 3001 | Docker, a browser |
| `node scripts/smoke-*.mjs` | Real HTTP requests against a **running** project: `smoke-api` (sign-up, the confirmation email, sign-in, todos), `smoke-web`, `smoke-roles`, `smoke-social`, `smoke-i18n`, `smoke-uploads`, `smoke-search`, and `smoke-plurals` (the phone's plurals on an engine without `Intl.PluralRules`) | the project's services and apps running |

To run the template itself:

```bash
cd templates/full
cp .env.example .env
docker compose up -d
docker compose exec postgres psql -U postgres -d megastack -c "create extension if not exists pg_trgm"   # once
pnpm install && pnpm db:generate && pnpm db:migrate && pnpm dev
```

### Adding to the template

- **Forms use react-hook-form** with a Zod schema from `packages/contracts`, on the web and on the phone. This is a rule of the
  template (`templates/full/AGENTS.md`), not a preference.
- **Components come from shadcn first** (then its registries) before anyone writes a custom one.
- **Changing a feature:** edit the files in `templates/full`. If a line belongs to one feature but lives in a shared file, put
  it between markers.
- **Both sides of a `!feature` pair must compile together** in the full template, because that is what gets type-checked and
  run. Never declare the same name twice; use a value the "on" branch reassigns instead.
- **Adding a feature:** add its entry to `src/manifest.ts` (files, JSON keys), mark its lines, add a combination to
  `scripts/matrix.mjs`, add asserts to `scripts/check-keys.mjs`, and describe it in this README and in
  `templates/full/README.md`.
- **Tests for a feature** go in the project's `test` folders. A test file that belongs to one feature is listed in that
  feature's `paths` in `src/manifest.ts`; a few lines of one are put between markers. Every test must be seen to **fail
  first** (break the code it covers and run it). For browser tests that means breaking the app on purpose.
- **Before you open a pull request:** `pnpm check && pnpm matrix --tests`. If you changed behaviour, run the matching smoke
  script against the running template. If you touched a page the browser tests click, run `pnpm matrix --e2e browser-pay`.

### Publishing (maintainers)

```bash
pnpm check && pnpm build        # then the matrix with tests and browser tests (pnpm matrix --e2e)
npm pack --dry-run              # look at the file list: dist/ and templates/, no .env, no node_modules, no migrations
npm version <new version>       # or edit package.json; then tag and push
npm publish                     # also runs the build and `pnpm check` first (prepublishOnly)
```

`files` in `package.json` is `dist` and `templates`, without `templates/full/packages/db/drizzle`. To test the package before
publishing, run `npm pack` and then, from an empty folder, `pnpm dlx "file:/absolute/path/to/create-megastack-<version>.tgz" my-app`.

Keep `templates/full/pnpm-lock.yaml` current (`pnpm install --lockfile-only` in `templates/full`) so the template itself
installs with `--frozen-lockfile`. A generated project installs with `--no-frozen-lockfile`, so the lockfile there is trimmed
to its features.

**Known gaps** (nothing here is hidden): a native Turkish and Arabic reader has not checked the newest texts; iyzico has never
called the payment webhook (it needs a public address); the GitHub release workflow has run against a local registry but not
yet on GitHub itself; nothing has run on a real Android phone; the optional hidden key prompt was tried by hand, not by a test.

## Troubleshooting

| What you see | Why, and what to do |
|---|---|
| `Unknown feature "x". Choose from: ...` | A typo in `--with` or `--without`. The message lists the valid names |
| `"payment" needs "worker"` | Add the feature it names to `--with`, or remove the one that needs it |
| `... is not empty` | The folder must be empty or not exist |
| `"My App" must be lowercase letters, digits and dashes` | The folder name becomes the package name |
| `IYZICO_API_KEY does not start with "sandbox-"` | Only sandbox keys go into a new project. Get them from iyzico's **sandbox** merchant panel |
| `pnpm first-run`: **Docker is not installed / not running** | Install and start Docker Desktop, wait until it says it is running, run it again |
| `pnpm first-run`: **DATABASE_URL points to X, which is not on this computer** | By design: see [Several computers](#several-computers-and-services-that-are-not-on-your-computer). Run `pnpm db:migrate` yourself |
| `Port 5432 is taken by another program` | Often another project's Docker. Stop it, or put `POSTGRES_PORT=15432` in `.env` and use the same port in `DATABASE_URL` (`REDIS_PORT`, `MAILPIT_*`, `S3_*` work the same way) |
| `This project needs Node >=24` | Install a newer Node and open a new terminal |
| `Invalid environment:` at API start | A setting is missing or wrong. The list names each one; values are never shown |
| No confirmation email | Open http://localhost:8025 (Mailpit). Is Docker up? Is `SMTP_PORT` the port Mailpit uses (1025)? |
| `Run the database tests with pnpm test: this is not the test database` | You ran a test file directly. Use `pnpm test` (or `pnpm --filter @workspace/db test test/x.test.ts`) |
| `There are no migrations yet: run pnpm db:generate first` | Run `pnpm first-run`, or `pnpm db:generate` |
| Browser tests: **We could not create the account** / **No email for ... in Mailpit** | The sign-up limit (5 per 10 minutes per address): wait a few minutes. Or Docker or the API is not up. Or the mail server is not a Mailpit on `localhost:8025`: set `E2E_MAILPIT_URL` |
| Browser tests: no browser found | `pnpm --filter @workspace/web exec playwright install chromium`, or `E2E_CHROME=1` to use Chrome |
| Paying says the keys are missing | Put `IYZICO_API_KEY` and `IYZICO_SECRET_KEY` in `.env` and restart `pnpm dev` |
| iyzico refuses the buyer | An email ending in `.test` is refused. Use another address |
| The phone app stays blank on an Android emulator | `adb reverse tcp:3001 tcp:3001` |
| A red "Can't find ViewManager" screen on Android | Update Expo Go to 58.0.6 or newer |
| On Windows, `pnpm test` crashes while closing | A test that opens a connection must close it in `after()`; the runners set `process.exitCode` and never call `process.exit()` |

## Questions

**Can I use npm or yarn in the created project?**
No. The project relies on pnpm workspaces and pnpm's settings in `pnpm-workspace.yaml`.

**Why are versions pinned instead of the latest?**
Because a starter that installs untested versions breaks on the day one of them changes. Upgrade one package at a time in your
project and run `pnpm check-types && pnpm lint && pnpm test`.

**Why RustFS for local uploads?**
The code only needs an S3-compatible API, set by the `S3_*` variables. RustFS is an open-source (Apache-2.0) server that
provides one locally. In production, point the same variables at any S3-compatible service; nothing else changes.

**I did not choose a feature. Can I add it later?**
Not automatically. Create a second project with that feature and copy the parts across; `src/manifest.ts` lists the files each
feature owns.

**Is the payment feature ready for real money?**
No. It uses iyzico's sandbox, and the card form is yours, so card numbers pass through your server: a real shop must meet
PCI DSS first. It is a working, tested starting point.

**Can I use it for something that is not a shop?**
Yes. Replace `DEMO_ITEMS` with whatever you sell (plans, bookings, tickets). The rules in the table above stay the same.

**Does it work with a database that is not on my computer?**
Yes. Only `pnpm first-run` insists on a local one. See
[Several computers](#several-computers-and-services-that-are-not-on-your-computer).

**Is the mobile app tested on iPhone and Android?**
Yes: on the iPhone simulator (iOS 27) in Expo Go and in a development build, and on an iPhone in Expo Go; on the Android emulator
(Android 17) in Expo Go and in a development build, Arabic right to left included. Not yet on a real Android phone.

**Where do I report a problem?**
Open an issue at https://github.com/megastacklabs/megastack/issues with the command you ran (including the options) and the error.

## What is new since 0.2.1

- **Turkish is built in** (English, Arabic and Turkish), with a check that every language has the same keys and placeholders.
- **Tests come with every project** (`pnpm test`): the shared rules, every database query, the API app, the languages, the
  phone's plurals. They build their own database from your migrations.
- **`demo` feature:** a copy of the app that resets itself every hour, safe on two locks.
- **`pnpm first-run`** and a "continue on another computer" guide. Every new project also gets its own random sign-in secret.
- **A GitHub release workflow** with `docker`: images built and pushed on every push to `main`.
- **`payment` feature:** a public shop that takes a card through iyzico's sandbox, with our own card form, 3D Secure, a webhook
  that only asks iyzico, whole refunds, a worker that settles what got lost, and tests against a fake iyzico.
- **`e2e` feature:** Playwright browser tests, `pnpm test:e2e`.
- **For maintainers:** `pnpm matrix` has fourteen combinations, `--tests` and `--e2e`; `pnpm check` now also guards that a
  feature left out leaves no trace.

## License

MIT. See [LICENSE](LICENSE).

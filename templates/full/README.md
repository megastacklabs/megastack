# Megastack

A Turborepo + pnpm monorepo: **Next.js**, **Hono**, **Drizzle + PostgreSQL**, **Better Auth**, **Zod**,
**react-hook-form**, **TanStack Table v9** and **shadcn/ui** (on base-ui), with the database, the validation schemas and
the TypeScript config shared between the apps.

## First run

```bash
docker compose up -d          # Postgres, Redis, a fake mail server (Mailpit)
pnpm db:generate              # writes a migration from packages/db/src/schema
pnpm db:migrate               # applies it
pnpm dev                      # starts everything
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

# create-megastack

One command that creates a full-stack TypeScript monorepo: a **Next.js** web app, a **Hono** API with **Better Auth**,
a shared **Drizzle + PostgreSQL** database package, and (if you want them) a background worker, file uploads, an
**Expo** mobile app, languages with right-to-left support, a product search, and Docker deployment.

```bash
pnpm create megastack my-app
```

You choose the features; the project you get contains only the code for those features, already wired together,
type-checked and linted.

## Contents

- [Quick start](#quick-start)
- [What you get](#what-you-get)
- [Optional features](#optional-features)
- [Command options](#command-options)
- [The project it creates](#the-project-it-creates)
- [How it works](#how-it-works)
- [Working on create-megastack itself](#working-on-create-megastack-itself)
- [Questions](#questions)
- [License](#license)

## Quick start

You need **Node.js 24 or newer**, **pnpm**, and **Docker** (for the local database, Redis and mail server).

```bash
pnpm create megastack my-app      # asks which features you want, then installs
cd my-app
docker compose up -d              # Postgres, Redis, a fake mail server
pnpm db:generate                  # writes a migration from the schema
pnpm db:migrate                   # applies it
pnpm dev                          # web on :3000, API on :3001
```

Open http://localhost:3000/signup, create an account, and read the confirmation email at http://localhost:8025.

Prefer `npx`? `npx create-megastack my-app` does the same. The created project always uses pnpm.

## What you get

Every project has this base, whatever you choose:

| Part | What it is |
|---|---|
| `apps/web` | Next.js 16 (App Router, React 19): sign-up with email confirmation, sign-in, password reset, a dashboard with a sidebar, and a todos page with a form (react-hook-form + Zod) and a table (TanStack Table v9) with server-side paging, sorting and PostgreSQL full-text search, and dates shown with their time |
| `apps/api` | Hono + Better Auth: `/api/auth/*` and a REST example at `/api/v1/todos`, with sessions and rate limits stored in Redis |
| `packages/db` | Drizzle ORM + PostgreSQL. **One** database package: the web app and the API call the same queries |
| `packages/contracts` | Zod schemas shared by the web app, the API and the mobile app |
| `packages/ui` | shadcn/ui components on base-ui, with Tailwind CSS |
| `packages/emails` | React Email templates and the SMTP sender |
| `packages/i18n` | The message files. Every sentence the user reads comes from here |
| `packages/typescript-config`, `packages/eslint-config` | Shared settings |
| `compose.yaml`, `.env.example` | Local Postgres, Redis and Mailpit, and one documented `.env` for every app |

Versions are **pinned and tested together**, not "latest at install time": Next.js 16.4, React 19.3, Hono 4.13,
Better Auth 1.7, Drizzle ORM 0.45, Zod 4.6, TanStack Table 9.3, Expo SDK 58, TypeScript 7.0, Turborepo 2.11, pnpm 12.

## Optional features

| Feature | Name for `--with` | What it adds |
|---|---|---|
| Roles and admin | `roles` | Better Auth's admin plugin, a Users page (sortable, searched by name or email) where an admin changes roles, a 403 page, a `make-admin` command, a permission check for API routes and pages |
| Social sign-in and email codes | `social` | A Google button (shown only when you set the keys) and 6-digit codes by email instead of a confirmation link, typed into a cell-per-digit input (web and phone) that confirms on the last digit |
| Languages and RTL | `i18n` | next-intl with English and Arabic, `/ar/...` addresses, a language switcher, right-to-left layout, the Cairo font for Arabic |
| Background worker | `worker` | A BullMQ worker in its own process, a `packages/queue` package with typed jobs, and an example job |
| File uploads | `uploads` | Direct browser-to-storage uploads with signed addresses (any S3-compatible service; RustFS locally), WebP copies made by the worker, a Files page. Needs `worker` |
| Docker deploy | `docker` | One `Dockerfile` with an image per app, an entrypoint that checks settings and applies migrations under a lock, and a `pnpm release` script. Explained in the project's `deploy/README.md` |
| Mobile app | `mobile` | An Expo (React Native) app with Expo Router: sign-up, sign-in, then the phone's own bottom tab bar (`NativeTabs`) with the same todos through the API (TanStack Query) and a Settings tab drawn with `@expo/ui` (SwiftUI / Jetpack Compose); forms with react-hook-form and the shared Zod schemas. With `i18n` it is also in Arabic, fully right-to-left after a restart (a development build, not Expo Go), with Cairo; other languages use Roboto |
| Product search | `search` | A Products page with suggestions while typing: ranked PostgreSQL full-text search (weighted fields, GIN indexes) that also takes half words, parts of a code and, with `pg_trgm`, typos. Arabic spelling variants and digits are folded. Comes with 16 sample products (`seed-products`). The API answers the same search (`/api/v1/products`), and with `mobile` the phone app has it on a Products tab |

Features combine freely. The only rule is that `uploads` needs `worker`.

## Command options

```
create-megastack [folder] [options]
```

| Option | What it does |
|---|---|
| `folder` | Where to create the project. Its name becomes the project name, so use lowercase letters, digits and dashes. Asked for when left out |
| `--yes`, `-y` | No questions: every feature |
| `--with a,b` | No questions: only these features. `--with ""` gives the base alone |
| `--without a,b` | No questions: every feature except these |
| `--scope name` | The scope of the internal packages. Default `workspace`, which gives `@workspace/db`; `--scope acme` gives `@acme/db` |
| `--no-install` | Do not run `pnpm install` |
| `--no-git` | Do not run `git init` |

Examples:

```bash
pnpm create megastack my-app                                  # answer the questions
pnpm create megastack my-app --yes                            # everything
pnpm create megastack my-app --with roles,i18n                # the base + two features
pnpm create megastack my-app --without mobile,docker --scope acme
```

The folder must be empty or not exist yet.

## The project it creates

```
my-app/
  apps/
    web/         Next.js: the pages
    api/         Hono + Better Auth: the HTTP API
    worker/      BullMQ worker                      (worker)
    mobile/      Expo app                           (mobile)
  packages/
    db/          Drizzle schema, migrations, shared queries
    contracts/   Zod schemas shared by every app
    queue/       Job names, payload schemas         (worker)
    i18n/        Message files, one JSON per language
    emails/      Email templates and the sender
    ui/          shadcn components
    typescript-config/  eslint-config/
  deploy/        entrypoint.mjs, release.mjs        (docker)
  Dockerfile                                        (docker)
  compose.yaml   Local Postgres, Redis, Mailpit (and RustFS with uploads)
  .env.example   Every setting, explained
  AGENTS.md      The rules the code follows, and the bug behind each one
  .mcp.json      Official MCP servers for AI tools: shadcn, Next.js DevTools, Better Auth docs
  .claude/       Turns on Expo's official Claude Code plugin (skills + Expo MCP)  (mobile)
  README.md      How to run and change this project
```

Useful commands inside it:

| Command | What it does |
|---|---|
| `pnpm dev` | Starts the web app, the API and the worker |
| `pnpm check-types`, `pnpm lint` | Checks every package |
| `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:studio` | Migrations and a database browser |
| `pnpm auth:generate` | Rewrites the auth tables after you change Better Auth plugins |
| `pnpm --filter ./apps/mobile start` | Starts the mobile app (mobile) |
| `pnpm release` | Builds, pushes and deploys the Docker images (docker) |
| `pnpm --filter @workspace/db seed-products` | Loads the sample products (search) |

The created project has its own `README.md` and `AGENTS.md`. Read them: they explain where things are and which
decisions you should not undo by accident.

## How it works

Most generators assemble a project from pieces. This one does the opposite:

1. `templates/full` is **one complete, runnable monorepo with every feature switched on**. It is developed and tested
   like any normal project.
2. The generator copies it and **removes** what you did not choose. So every project it creates is a subset of
   something that already ran.

Removing happens in four ways, all driven by `src/manifest.ts`:

| Tool | Example |
|---|---|
| Delete whole files and folders | `apps/worker` when `worker` is off |
| Delete keys from JSON files | the `sharp` dependency when `uploads` is off |
| Move a folder's contents | `app/[locale]/*` moves up to `app/*` when `i18n` is off |
| Cut marked lines out of shared files | see below |

Lines that belong to a feature but live in a shared file sit between markers:

```ts
import { todos } from "./routes/todos"
// @feature roles
import { admin } from "./routes/admin"
// @end
```

The marker lines are always removed; the lines between them stay only when the feature is on. `// @feature !roles`
keeps its lines only when the feature is **off**. The same markers work as `# ...`, `/* ... */`, `{/* ... */}` in JSX
and `<!-- ... -->` in Markdown. A marker must be alone on its line, and an unknown or unclosed marker stops the
generator with the file and line.

Finally the placeholders are replaced (`megastack` becomes your project name, `@workspace/` your scope), `_gitignore`
becomes `.gitignore`, `.env.example` is copied to `.env`, and `pnpm install` and `git init` run.

One thing is renamed instead of removed: with `search`, `packages/db/search-migration` becomes the project's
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

### The tests

| Command | What it proves | Needs |
|---|---|---|
| `pnpm check` | The marker remover (nesting, `!feature`, every comment style, broken markers refused) and the Arabic-digits helper | nothing |
| `pnpm matrix` | Generates ten feature combinations into `out/` and runs install, type check, lint and the web build on each. `pnpm matrix roles mobile` runs only those. Logs are in `out/<name>.log` | internet, a few minutes |
| `node scripts/smoke-plurals.mjs` | The phone app picks the right plural form on an engine without `Intl.PluralRules` | `pnpm install` in `templates/full` |
| `node scripts/smoke-api.mjs` and the other `smoke-*.mjs` | Real HTTP requests against a **running** project: sign-up, the confirmation email, sign-in, todos, roles, languages, uploads, product search | the project's services and apps running |

To run the template itself:

```bash
cd templates/full
cp .env.example .env
docker compose up -d
docker compose exec postgres psql -U postgres -d megastack -c "create extension if not exists pg_trgm"   # once
pnpm install && pnpm db:generate && pnpm db:migrate && pnpm dev
```

### Adding to the template

- **Forms use react-hook-form** with a Zod schema from `packages/contracts`, on the web and on the phone. This is a
  rule of the template (`templates/full/AGENTS.md`), not a preference.
- **Changing a feature:** edit the files in `templates/full`. If a line belongs to one feature but lives in a shared
  file, put it between markers.
- **Both sides of a `!feature` pair must compile together** in the full template, because that is what gets
  type-checked and run. Never declare the same name twice; use a value the "on" branch reassigns instead.
- **Adding a feature:** add its entry to `src/manifest.ts` (files, JSON keys), mark its lines, add a combination to
  `scripts/matrix.mjs`, and describe it in this README and in `templates/full/README.md`.
- **Before you open a pull request:** `pnpm check && pnpm matrix`. If you changed behaviour, run the matching smoke
  script against the running template.

### Publishing (maintainers)

```bash
pnpm build                 # compiles src/ to dist/
npm pack --dry-run         # look at the file list: dist/ and templates/, no .env, no node_modules
npm publish                # also runs the build and `pnpm check` first
```

To test the package before publishing, run `npm pack` and then, from an empty folder,
`pnpm dlx "file:/absolute/path/to/create-megastack-<version>.tgz" my-app`.

## Questions

**Can I use npm or yarn in the created project?**
No. The project relies on pnpm workspaces and pnpm's settings in `pnpm-workspace.yaml`.

**Why are versions pinned instead of the latest?**
Because a starter that installs untested versions breaks on the day one of them changes. Upgrade one package at a
time in your project and run `pnpm check-types && pnpm lint`.

**Why RustFS for local uploads?**
The code only needs an S3-compatible API, set by the `S3_*` variables. RustFS is an open-source (Apache-2.0) server
that provides one locally. In production, point the same variables at any S3-compatible service; nothing else changes.

**I did not choose a feature. Can I add it later?**
Not automatically. Create a second project with that feature and copy the parts across; `src/manifest.ts` lists the
files each feature owns.

**Is the mobile app tested on iPhone and Android?**
Yes: on the iPhone simulator (iOS 27) in Expo Go and in a development build, and on an iPhone in Expo Go; on the
Android emulator (Android 17) in Expo Go and in a development build, Arabic right to left included. Not yet on a real
Android phone (the Arabic keyboard and haptics).

**Where do I report a problem?**
Open an issue at https://github.com/megastacklabs/megastack/issues with the command you ran (including the
options) and the error.

## License

MIT. See [LICENSE](LICENSE).

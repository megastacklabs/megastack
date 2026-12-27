# Rules of this repo (each one is here because of a real bug)

## HARD RULE: shadcn first, no custom component before checking

Before you build a UI component, or keep a hand-made one you are changing:

1. **Check shadcn**: the list at ui.shadcn.com/docs/components, and `pnpm exec shadcn search @shadcn -q <word>` from
   `packages/ui`. It may go by another name: page buttons are `Pagination`, "nothing here" is `Empty`, a notice is
   `Alert`, a list row is `Item`, an icon inside a field is `InputGroup`, a list of suggestions is `Combobox`.
2. **Then well-known shadcn registries** (`@reui/...`, `@magicui/...` and others).
3. **Write your own only when none of them fits**, and say what you checked and why it does not fit BEFORE you write it.

Suggestion boxes: `Combobox` is for picking one item from a list and does not accept free text. A search box where
any text may be typed is an `Autocomplete`, which shadcn itself does not have: use `@reui/autocomplete`.

## Structure

- `packages/db` is the ONE database package. Web and API both call its queries (`packages/db/src/queries`); never write
  the same query twice in two apps. Migrations are generated, never hand-written: `pnpm db:generate && pnpm db:migrate`.
- `packages/contracts` holds the Zod schemas shared by web and API. Its error messages are CODES (`EMAIL_INVALID`), never
  English: each client translates them (`useFieldError` in web). Server actions return codes too.
- After changing Better Auth plugins in `apps/api/src/lib/auth.ts`, run `pnpm auth:generate` (it rewrites the auth schema).
- `apps/api` and background processes run with `tsx` and are NOT reloaded by `start`: restart them after an edit.

## Tests (`pnpm test`)

- **Write the test first and watch it fail**, then the code. A test that has never failed may not be able to.
- `pnpm first-run` (services up, migrations written), then `pnpm test`. The database tests build their own database from YOUR
  migrations (`<database>_test`; `<database>_api_test` for the API tests), so they never touch your data, and a
  broken migration fails them. One file: `pnpm --filter @workspace/db test test/todos.test.ts`.
- `packages/contracts/test` needs nothing running. `packages/db/test` runs every query: who sees what, pages, sorting
  and search. `apps/api/test` calls the app itself (`app.request("/health")`), with no port and no server.
- **Every database test makes its own person** (`makeUser()` in `packages/db/test/helpers.ts`) and looks only at its
  own rows: the files share one database, so a test never counts "all" the rows.
- **`helpers.ts` refuses a database whose name does not end in `_test`.** Keep that: it is what stops a test file run
  by hand from writing into your data.
- A runner (`test/run.ts`) sets `process.exitCode` and never calls `process.exit()`: on Windows, Node crashes when it
  quits while a connection is still closing. A test that opens a connection closes it in `after()`, or the run never ends.
<!-- @feature e2e -->
- **Browser tests** (`pnpm test:e2e`, `apps/web/e2e`, Playwright) are separate from `pnpm test`: they need the app and Docker services running, and make one new account per run. A change to a page a test clicks (a label, a button text) changes the test with it. Find things by what a person sees (`getByRole`, `getByLabel`), never by class names. A link must be a real link (`<Link className={buttonVariants(...)}>`), not a `Button` rendered as a link: a screen reader then calls it a button, and the test finds it by the wrong role. Playwright's own output stays out of `apps/web` (`outputDir`): `next dev` reads every file there for CSS class names, and text from a snapshot can break the stylesheet.
<!-- @end -->
- `scripts/first-run.test.mjs` checks the rules of `pnpm first-run` (no Docker needed); `pnpm test` runs it first.
<!-- @feature docker -->
- `scripts/deploy.test.mjs` checks that the release workflow and `deploy/release.mjs` agree (no Docker needed).
<!-- @end -->
<!-- @feature !e2e -->
- Not covered: signing in, and the web pages. Try those by hand.
<!-- @end -->
<!-- @feature e2e -->
- Not covered by any test: the pages the browser tests do not visit, and the look of a page. Try those by hand.
<!-- @end -->

<!-- @feature docker -->
## Release images (`pnpm release`, `.github/workflows/release.yml`)

- **The workflow only calls `deploy/release.mjs`.** Never copy build logic into the YAML: the images from GitHub and from
  `pnpm release` must stay the same.
- **A new app** goes into `ALL` in `release.mjs` AND gets a `DEPLOY_HOOK_<APP>` line in the workflow's `env`
  (`scripts/deploy.test.mjs` fails when they differ).
- **Deploy hooks are secrets, `NEXT_PUBLIC_API_URL` is a variable.** An empty variable arrives as `""`, so read it with
  `||`, not `??`.
- **The registry path must be lower case** (`${GITHUB_REPOSITORY_OWNER,,}`): `ghcr.io` refuses capital letters.
- `release.mjs` refuses to run when no migration creates the tables: a deploy without them starts an empty database.
<!-- @end -->

## First run (`pnpm first-run`, `scripts/first-run.mjs`)

- **It only ever touches a database on this computer**: it refuses a `DATABASE_URL` whose host is not `localhost`,
  `127.0.0.1` or `[::1]` (`isLocalDatabase`), before it starts anything. Never loosen that.
- **It never changes an existing `.env`.** A missing one is made from `.env.example`, with a new random sign-in secret.
- **It writes the first migration only when none creates the tables** (`hasMigrations` looks for `CREATE TABLE`, not for
  drizzle's journal: with search a new project already has a journal). It then applies migrations, nothing else.
- **A new service in `compose.yaml` that publishes a port gets a line in `PORTS`** (`first-run-lib.mjs`), so a taken port
  is answered with the setting to change.
- The rules it relies on live in `first-run-lib.mjs` and are tested without Docker (`scripts/first-run.test.mjs`):
  change them test first. Tooling here is Node, not a shell script.

<!-- @feature demo -->
## Demo site (`packages/db/src/demo.ts`)

- **Never loosen the two locks** (`demoResetAllowed` in `packages/contracts/src/demo.ts`): `DEMO_SITE` exactly `"true"`
  AND a database whose name ends in `_demo`. The reset deletes everything, so a site that is not a demo must never run it.
  `resetDemo()` reads both itself; do not add a parameter that skips them.
- **A reset empties every table not on `KEEP`** (the sign-in tables). A new table needs no change. A table that must
  survive a reset goes on `KEEP`, and that is a decision to explain in the pull request.
- **What a visitor sees after a reset is `seedDemo()`.** When you add a page that needs data to look alive, seed it there.
- **The shared logins are `DEMO_LOGINS`** (`packages/contracts/src/demo.ts`); their passwords come from settings
  (`pnpm --filter @workspace/api demo-logins`), never from code or the seed.
- **Visitors get their own sign-in by email** (`apps/api/src/routes/demo.ts`), good for `DEMO_ACCOUNT_MINUTES`. The
  visitor's address is never stored. The route sends mail to an address a stranger typed: keep its limits.
- **A removed sign-in must leave Redis too** (`forgetSignIns` in `packages/queue/src/demo.ts`): Better Auth reads Redis
  before the database, so deleting the database rows alone signs nobody out.
- **What a demo refuses is one function** (`demoBlocks` in `apps/api/src/lib/demo.ts`, used by the `hooks.before` in
  `lib/auth.ts`). A new Better Auth route that changes a password, an email address or an account goes in
  `DEMO_LOCKED_PATHS` and gets a line in `apps/api/test/demo.test.ts`.
<!-- @feature roles -->
- **A demo admin's changes are an allowed list** (`ADMIN_CHANGES` in the same file): a new admin route is refused until
  it is added, and a visitor's admin acts on their own two accounts only.
<!-- @end -->
- The worker schedules the reset (`apps/worker/src/demo.ts`); the Redis key `demo-reset` makes one worker do it, and
  `demo-resetting` is what the web's `proxy.ts` reads to show `/back-soon`. Test it by hand: delete `demo-reset`,
  restart the worker.
<!-- @end -->

<!-- @feature payment -->
## Payments (`packages/payments`, `packages/db/src/queries/{orders,payments,refunds}.ts`)

- **Never use iyzico's hosted payment form** (Checkout Form). It has no Arabic. The card form is ours
  (`apps/web/components/payment`) and calls iyzico's API through `apps/api`.
- **A card number never reaches a log, an error message, a database column or the web server.** It goes from the browser to
  `POST /api/v1/orders/:number/pay` and on to iyzico, nothing else. The form fields have **no `name`** on purpose. `apps/api/test/orders.test.ts`
  checks the logs. A real client has to meet PCI DSS.
- **Never ask a customer for an identity number.** iyzico's API wants the field; `packages/payments` sends a fixed test value.
- **The server sets every price** (`lineTotals` in `packages/contracts/src/order.ts`). The browser sends item ids and
  quantities only. Money is a string of kuruş-exact decimals: use `toKurus`/`fromKurus`, never floats.
- **The browser is never believed that a payment worked.** An order becomes `paid` only after the API asked iyzico
  (`checkPayment`) and the amount, the order and the currency matched. The callback and the webhook only trigger that
  question. A payment that may have been taken is never expired by the sweep.
- **A refund is written as `due` in the same transaction that owes it, then sent** (`refundNow`, and the worker's
  `sendDueRefunds` for the ones iyzico did not answer). Whole refunds only, one per order, sent once (the reference is the refund's id).
- **Only sandbox keys.** `create-megastack` refuses keys that do not start with `sandbox-`, and `.env` is the only place keys go
  (never `.env.example`, never a log). Only `apps/api` and `apps/worker` read them.
- **Tests run against a fake iyzico** (`apps/api/test/orders.test.ts`, `packages/db/test/shop-helpers.ts`), never the real one. A new payment
  rule gets its test first, then break the code and watch it fail.
- **Customers use the public shop, staff use the dashboard.** `/shop` and `/orders` live in `apps/web/app/[locale]/(shop)` with their
  own header (`components/payment/shop-header.tsx`); Sales stays in `(dashboard)/dashboard/sales` (`order:read`). Orders need a signed-in
  user, so `/orders` is behind `requireSession`; `/shop` is open and shows the buy form only to a signed-in person.
- New texts go in every language (`shop`, `orders`, `sales`, `errors`, `validation`).
<!-- @end -->

## Forms

- **Every form uses react-hook-form with a Zod schema from `packages/contracts`, in the web app AND in the mobile
  app.** No form keeps its fields in `useState`. Web: `useForm` + `zodResolver` + the `Field` components. Mobile:
  `useForm` + `zodResolver` + `FormField` (`apps/mobile/src/components/ui.tsx`).
- **A field that holds digits folds them with `asciiDigits`** (`packages/contracts/src/digits.ts`) before it checks
  or sends them. An iPhone or a browser with an Arabic keyboard types "٠١٢٣", which fails `\d` and `Number()`: a code
  field that strips non-digits with `\D` threw away every digit typed.
<!-- @feature social -->
- **A code is typed one digit per cell**: `InputOTP` on the web (`packages/ui/src/components/input-otp.tsx`) and
  `CodeInput` / `FormCodeField` on the phone (`apps/mobile/src/components/code-input.tsx`). The cells always run left
  to right, also in Arabic. There is NO confirm button: the last digit sends the code. After a wrong code the cells
  turn red, empty, and the cursor is back in the first one.
<!-- @end -->

## Data tables, search and dates

- **Every data table pages, sorts and searches on the server**, with that state in the address. TanStack Table only
  draws the page it is given. Copy the todos table (`dashboard/todos` and `queries/todos.ts`).
- **The page controls are `DataTablePagination`** (`apps/web/components/data-table-pagination.tsx`, shadcn's data table
  pagination), with `features` and `serverPagination()` from the same file. Do not draw your own Previous and Next.
- **Only chosen columns sort.** The value from the address is checked against a fixed list with a default, so it is
  never part of the SQL. `id` is the second sort key (a page never repeats or skips a row), and the count uses the same
  filter as the rows.
- **The search field uses PostgreSQL full-text search** (`matches()` in `packages/db/src/queries/search.ts`): whole
  words, in any order and form, not half words. Each searched column has a GIN index per language in the Drizzle
  schema, written exactly like the query (`schema/todo.ts`), or Postgres will not use it. `ILIKE` (with `partOf()`) is
  only for what is not words: codes, order numbers, email addresses.
- **Each language has its own search setting** (`english`, `arabic`, `turkish`, ...): add it to the query AND add its
  index. A text with one translation per language is searched in the page's language and in English.
- **Every date column shows the date AND the time** (`{ dateStyle: "medium", timeStyle: "short" }` with next-intl's
  formatter), in the one time zone set in `packages/i18n/src/config.ts`.

<!-- @feature search -->
## Product search (`packages/db/src/queries/products.ts`)

The pattern for a search box over things people browse (products, places). Admin tables follow the rules above.

- **Two steps.** Real matches first: every word, in any form or as the start of a word, a name match above a
  description match, or any part of a code. Only when there are none: names that are close (`pg_trgm`, for typos), and
  the page says "No exact match".
- **What a person types never becomes search syntax**: only letters and digits are kept, word by word.
- **Spellings are folded in one place** (`fold()` in `schema/product.ts`), used by the stored columns and the query.
- **Changing the stored columns** (a new language: one line in the `case` of `schema/product.ts` AND one in
  `wordQuery()`; or a change to `fold()`): `pnpm db:generate` drops and re-adds the column but NOT its index. Add the
  `CREATE INDEX` lines from the first product migration to the end of the new one, or search gets slow without a word.
- **The first migration (`..._search_setup.sql`) turns on `pg_trgm`**: do not delete it. A hosted database must allow
  the extension (most do).
- **A list that is not a table pages with shadcn's `Pagination`**, whose links take `render={<Link href="…" />}`
  (added here, like `clearLabel` on the ReUI search box in `components/reui`: keep both if you update the component).
- **Suggestions come from a Route Handler** (`app/api/products/search`), not a Server Action: actions run one at a
  time, so keystrokes would queue.
- **The API answers the same search** (`GET /api/v1/products?q=&locale=&page=&pageSize=`, signed in, at most 50 per
  page). The web and the API both call `searchProducts()`: change the search there, never in one of them.
<!-- @feature mobile -->
- **The phone's Products tab** (`apps/mobile/src/app/(app)/(products)`) uses that route: the header's own search field
  (`Stack.SearchBar`), the next page on scroll. On Android the keyboard and the field take the first Back presses, and
  the next one would jump to the first tab with the search still open: the `BackHandler` there closes it instead. Keep it.
<!-- @end -->
<!-- @end -->

## Web (Next.js 16)

- Read `apps/web/AGENTS.md` first: this Next version differs from older ones (`proxy.ts` is the old middleware).
- `proxy.ts` only checks that a session COOKIE exists. The real check is `requireSession()` in the dashboard layout.
- A form that JavaScript submits still needs `method="post"`: a GET fallback would put the password in the address bar.
- The layout with `<html>` must be the one that reads the language; do not add another layout above it.
<!-- @feature i18n -->
- **A new language** (English, Arabic and Turkish come with the project) is: its code in `locales` and its name in `localeNames`
  (`packages/i18n/src/config.ts`), a `messages/<code>.json` and its import in `src/index.ts` (`node packages/i18n/check-messages.mjs`
  compares it with English), the code in `CFBundleLocalizations` (`apps/mobile/app.json`), its plural line in
  `apps/mobile/src/lib/translate.ts`, and its search setting (the two bullets about search above).
<!-- @end -->
- If Turbopack shows old code from a workspace package, delete `apps/web/.next` and restart `pnpm dev`.

## UI (shadcn on base-ui, in `packages/ui`)

- Add components from `packages/ui` (`pnpm exec shadcn add <name>`, or `@registry/<name>` from any public registry:
  the CLI finds it in shadcn's index; the `shadcn` MCP server in `.mcp.json` can search them). Then check two things the CLI gets wrong: the
  component's npm dependency must be in `packages/ui/package.json` (not web's), and a hook it needs must live in
  `packages/ui/src/hooks`.
- base-ui is not Radix: links and custom triggers use the `render` prop (not `asChild`), and a menu label must sit inside
  a `DropdownMenuGroup`.

<!-- @feature mobile -->
## Mobile (Expo, in `apps/mobile`)

- **Text inputs are React Native's own `TextInput`**, through `Field` / `FormField` (`src/components/ui.tsx`). Do not
  use the SwiftUI text field of `@expo/ui` for a code, a phone or any digits: on an iPhone in a right-to-left language
  it draws NOTHING while its text is digits only (the digits appear when the box loses focus).
- **Never `fontWeight` with a custom font**: Android ignores it. Use `<Txt bold>`, which asks for the bold font by name.
- **Right-to-left is React Native's own switch** (`src/lib/i18n.tsx`): `I18nManager.forceRTL` mirrors what React
  Native draws, and on iOS the app's language (`AppleLanguages`, one of the `CFBundleLocalizations` in `app.json`)
  mirrors what iOS draws: the tab bar, the headers, the back button and the swipe back. Both apply when the app
  STARTS, so after a change of direction the app asks to be closed and reopened (`needsRestart`). Neither works in
  Expo Go: check Arabic in a development build (`pnpm --filter ./apps/mobile ios`). No `direction` style and no
  Expo Router `LocaleProvider` on top of it. `textAlign: "left"` means "where reading starts": never write
  `rtl ? "right" : "left"`. Use `marginStart` / `paddingEnd`, never left / right.
- **`t()` is `src/lib/translate.ts`** (`use-intl`, the core of next-intl). React Native's engine has no
  `Intl.PluralRules`, so every language of the app needs its `@formatjs/intl-pluralrules/locale-data/<code>.js` line
  there: without it that language's plurals come out wrong.
- **The tab bar is `NativeTabs`** (`src/app/(app)/_layout.tsx`): a tab is a folder with its own Stack, because native
  tabs draw no header. Every Stack uses `headerOptions(rtl)` from `src/components/ui.tsx`. Icons are SF Symbols (`sf`)
  and Material Symbols (`md`): no image files.
- **Native controls come from `@expo/ui`'s universal components** (`Host` around every tree), as on the Settings tab:
  SwiftUI on iPhone, Jetpack Compose on Android. Check a component's props in its `.d.ts` in `node_modules/@expo/ui`:
  the API changes with each SDK. Each platform keeps ITS OWN pattern: a single choice in Settings is a menu picker on
  iPhone and Material 3's single-choice menu on Android (`SelectableDropdownMenuItem` in a `DropdownMenuPopup`;
  `src/components/language-row.tsx` / `.android.tsx`). Never the universal `Picker` on Android: it draws a text-field
  dropdown with no arrow. Android icons come from `@expo/material-symbols` (`import check from
  "@expo/material-symbols/check.xml"`), Google's own Material Symbols.
  A `FieldGroup.Section` styles a `ListItem` as its row only when the `ListItem` is a DIRECT child: never wrap it.
- **The root layout waits for the FIRST session answer only.** `if (isPending) return null` on every refetch throws
  the whole navigation away and the person lands on the first screen in the middle of a flow.
- **`src/app/index.tsx` ("/") must exist and must not be protected.** A sign-in or sign-out removes the screen the
  person is on, the router then falls back to "/", and without that file it shows "Unmatched Route". It only
  redirects (to `/todos` or `/sign-in`).
- Never disable a focused `TextInput` to show "busy": Android moves the keyboard focus to the next button. Dim it.
- Data goes through TanStack Query hooks (`src/lib/todos.ts`), not `fetch` inside a screen.
- The script is `start`, not `dev`, on purpose: `pnpm dev` at the root must not open Expo.
- After you add or move a screen, delete `apps/mobile/.expo` if `tsc` rejects the new route (stale generated types).

<!-- @end -->
## Dependencies

- Versions are pinned on purpose (tested together). Upgrade one at a time and run `pnpm check-types && pnpm lint`.
- pnpm blocks dependency build scripts: a new native dependency needs an `allowBuilds` line in `pnpm-workspace.yaml`.

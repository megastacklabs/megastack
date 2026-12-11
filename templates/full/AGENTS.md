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

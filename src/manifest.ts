/**
 * What each OPTIONAL feature owns inside templates/full. Three ways a feature leaves a generated project:
 *   paths  whole files or folders deleted (relative to the project root)
 *   json   keys deleted from a JSON file, "a.b.c" = obj.a.b.c   (JSON has no comments, so no markers).
 *          An entry for messages/en.json applies to EVERY language file next to it.
 *   moves  folders moved up/down (used by i18n: app/[locale]/* -> app/*)
 * Lines shared with other features are wrapped in `@feature <name>` ... `@end` markers inside the file itself
 * (see strip.ts); the marker lines are always deleted, the lines between them only when the feature is off.
 */
export type FeatureName = "roles" | "social" | "i18n" | "uploads" | "docker" | "mobile" | "worker" | "search" | "demo" | "payment" | "e2e"

export type FeatureEntry = {
  /** Shown in the prompt. */
  label: string
  hint: string
  paths: string[]
  /**
   * Keys removed from JSON files. A string is a dotted path ("scripts.make-admin"); an array is an explicit path for
   * keys that contain dots themselves (["exports", "./queries/media"]).
   */
  json?: Record<string, (string | string[])[]>
  /** [from, to] pairs, applied after `paths`: the contents of `from` move into `to`, then `from` is removed. */
  moves?: [string, string][]
  /** [from, to] pairs, renamed when the feature is ON: for what the template cannot keep at its real address. */
  installs?: [string, string][]
  /** Features that must be on for this one to make sense (the prompt enforces it). */
  requires?: FeatureName[]
}

export const MANIFEST: Record<FeatureName, FeatureEntry> = {
  roles: {
    label: "Roles and admin",
    hint: "Admin plugin, a Users page with a role changer, a 403 page, requirePermission in Hono and Next",
    paths: [
      "packages/contracts/src/rbac.ts",
      "packages/db/scripts/make-admin.ts",
      "apps/api/src/middleware/require-permission.ts",
      "apps/api/src/routes/admin.ts",
      "apps/web/app/[locale]/forbidden.tsx",
      "apps/web/app/[locale]/(dashboard)/dashboard/users",
      "packages/db/src/queries/users.ts",
      "packages/contracts/test/rbac.test.ts",
      "packages/db/test/users.test.ts",
    ],
    json: {
      "packages/db/package.json": ["scripts.make-admin", ["exports", "./queries/users"]],
      // the Users page, its menu entry and the 403 page have no words left to show
      "packages/i18n/src/messages/en.json": ["users", "dashboard.nav.users", "dashboard.forbidden"],
    },
  },
  // The entries below are filled in as each feature is built (steps 3 to 6 of the plan).
  social: {
    label: "Social sign-in and email codes",
    hint: "Google sign-in, 6-digit codes by email instead of a link",
    paths: [
      "packages/emails/src/code-email.tsx",
      "packages/ui/src/components/input-otp.tsx",
      "apps/web/lib/auth-providers.ts",
      "apps/web/components/social-buttons.tsx",
      "apps/web/app/[locale]/(auth)/verify",
      "apps/mobile/src/app/(auth)/verify.tsx",
      "apps/mobile/src/components/code-input.tsx",
    ],
    json: {
      "packages/ui/package.json": ["dependencies.input-otp"],
      "apps/mobile/package.json": ["dependencies.react-native-confirmation-code-field", "dependencies.expo-haptics"],
      "packages/i18n/src/messages/en.json": ["auth.verify", "auth.social"],
    },
  },
  i18n: {
    label: "Languages and RTL",
    hint: "English, Arabic and Turkish, language switcher, right-to-left layout, Cairo font",
    // Deleted when the feature is OFF. The pass-through root layout goes so the real one (inside [locale]) can move up.
    paths: [
      "packages/i18n/src/messages/ar.json",
      "packages/i18n/src/messages/tr.json",
      "apps/web/components/language-switcher.tsx",
      "apps/web/app/layout.tsx",
      "apps/mobile/src/components/language-row.tsx",
      "apps/mobile/src/components/language-row.android.tsx",
      // the phone's plural tests: they are all about the languages
      "apps/mobile/test",
    ],
    // Applied after the deletes: the CONTENTS of the first folder move into the second, then the first is removed.
    json: {
      "apps/mobile/package.json": [
        "dependencies.@expo-google-fonts/cairo",
        "dependencies.@expo/material-symbols",
        "scripts.test",
        "devDependencies.tsx",
        "devDependencies.@types/node",
      ],
      "apps/mobile/app.json": ["expo.ios.infoPlist.CFBundleLocalizations"],
    },
    moves: [["apps/web/app/[locale]", "apps/web/app"]],
  },
  uploads: {
    label: "File uploads",
    hint: "S3-compatible storage (RustFS locally), signed direct uploads, WebP copies made by the worker",
    paths: [
      "apps/worker/src/image.ts",
      "apps/web/lib/storage.ts",
      "apps/web/app/api/upload",
      "apps/web/app/[locale]/(dashboard)/dashboard/files",
      "packages/db/src/schema/media.ts",
      "packages/db/src/queries/media.ts",
      "packages/ui/src/components/upload-dropzone.tsx",
    ],
    json: {
      "apps/web/package.json": ["dependencies.@better-upload/client", "dependencies.@better-upload/server"],
      "packages/ui/package.json": ["dependencies.react-dropzone", "dependencies.@better-upload/client"],
      "apps/worker/package.json": ["dependencies.@aws-sdk/client-s3", "dependencies.sharp"],
      "packages/db/package.json": [["exports", "./queries/media"]],
      "packages/i18n/src/messages/en.json": ["files", "dashboard.nav.files"],
    },
    requires: ["worker"],
  },
  docker: {
    label: "Docker deploy",
    hint: "One Dockerfile with an image per app, an entrypoint that migrates under a lock, a release script, a GitHub workflow that builds the images",
    // .github holds only the release workflow; a feature that adds more there needs its own paths
    paths: ["Dockerfile", ".dockerignore", "deploy", ".github", "scripts/deploy.test.mjs"],
    json: { "package.json": ["scripts.release"] },
  },
  mobile: {
    label: "Mobile app (Expo)",
    hint: "Expo Router app: sign-in, then a native tab bar with the todos and settings, through the same API and contracts",
    // .claude/settings.json only turns on Expo's Claude Code plugin (its skills AND the Expo MCP server)
    paths: ["apps/mobile", ".claude"],
    json: {
      "apps/api/package.json": ["dependencies.@better-auth/expo"],
      "packages/i18n/src/messages/en.json": ["mobile"],
    },
  },
  worker: {
    label: "Background worker",
    hint: "BullMQ worker, a shared queue package, an example background job",
    paths: ["apps/worker", "packages/queue"],
    json: {
      "apps/web/package.json": ["dependencies.@workspace/queue"],
      "apps/api/package.json": ["dependencies.@workspace/queue"],
    },
  },
  search: {
    label: "Product search",
    hint: "Suggestions while typing, typo tolerance, ranked full-text search (pg_trgm), sample products",
    paths: [
      "packages/db/search-migration",
      "packages/db/src/schema/product.ts",
      "packages/db/src/queries/products.ts",
      "packages/db/scripts/seed-products.ts",
      "packages/db/src/sample-products.ts",
      "packages/db/test/search.test.ts",
      "packages/contracts/src/search.ts",
      // shadcn and ReUI registry components only the Products page uses (alert.tsx stays: the demo banner uses it too)
      "packages/ui/src/components/reui",
      "packages/ui/src/components/scroll-area.tsx",
      "packages/ui/src/components/empty.tsx",
      "packages/ui/src/components/item.tsx",
      "packages/ui/src/components/pagination.tsx",
      "apps/web/app/api/products",
      "apps/api/src/routes/products.ts",
      "apps/mobile/src/app/(app)/(products)",
      "apps/mobile/src/lib/products.ts",
      "apps/web/app/[locale]/(dashboard)/dashboard/products",
    ],
    json: {
      "packages/db/package.json": ["scripts.seed-products", ["exports", "./queries/products"]],
      "packages/i18n/src/messages/en.json": ["products", "dashboard.nav.products"],
    },
    // The one migration drizzle-kit cannot write (it turns pg_trgm on). The template's own `drizzle` folder is never
    // copied (it holds this computer's migrations), so it waits next to it.
    installs: [["packages/db/search-migration", "packages/db/drizzle"]],
  },
  demo: {
    label: "Demo site",
    hint: "A demo that puts itself back to the start every hour: sign-up closed, visitors get a 60-minute sign-in by email, a banner, a \"back in a minute\" page",
    paths: [
      "packages/contracts/src/demo.ts",
      "packages/contracts/test/demo.test.ts",
      "packages/db/src/demo.ts",
      "packages/db/test/demo.test.ts",
      "packages/queue/src/demo.ts",
      "apps/api/src/lib/demo.ts",
      "apps/api/src/demo-logins.ts",
      "apps/api/test/demo.test.ts",
      "apps/api/src/routes/demo.ts",
      "apps/worker/src/demo.ts",
      "apps/web/components/demo-banner.tsx",
      "apps/web/components/demo-account-form.tsx",
      "apps/web/app/[locale]/back-soon",
      "apps/mobile/src/components/demo-account-form.tsx",
      "apps/mobile/src/lib/demo.ts",
      "packages/emails/src/demo-accounts.tsx",
    ],
    json: {
      "packages/db/package.json": ["dependencies.@workspace/contracts", ["exports", "./demo"]],
      "packages/queue/package.json": [["exports", "./demo"]],
      "apps/api/package.json": ["scripts.demo-logins"],
      "apps/worker/package.json": ["dependencies.@workspace/contracts"],
      "packages/i18n/src/messages/en.json": ["demo", "auth.signUp.demoSite", "errors.MAIL_FAILED"],
    },
    // The sample data the reset puts back is the search feature's (the Products page), so demo without search has only todos.
    requires: ["worker"],
  },
  payment: {
    label: "Payments (iyzico sandbox)",
    hint: "Pay with a card through iyzico: our own card form (never iyzico's hosted page), 3D Secure, webhook, orders, a full refund for admins. Asks for your sandbox keys",
    paths: [
      "packages/payments",
      "packages/db/src/schema/order.ts",
      "packages/db/src/queries/orders.ts",
      "packages/db/src/queries/payments.ts",
      "packages/db/src/queries/refunds.ts",
      "packages/db/test/shop-helpers.ts",
      "packages/db/test/orders.test.ts",
      "packages/db/test/payments.test.ts",
      "packages/db/test/refunds.test.ts",
      "packages/contracts/src/money.ts",
      "packages/contracts/src/order.ts",
      "packages/contracts/src/payment.ts",
      "packages/contracts/test/money.test.ts",
      "packages/contracts/test/order.test.ts",
      "packages/contracts/test/payment.test.ts",
      "apps/api/src/lib/payments.ts",
      "apps/api/src/routes/orders.ts",
      "apps/api/src/routes/payments.ts",
      "apps/api/src/routes/admin-orders.ts",
      "apps/api/src/routes/cards.ts",
      "apps/api/test/orders.test.ts",
      "packages/ui/src/components/empty.tsx", // the orders page's empty state; the product search uses it too
      "apps/web/lib/api-client.ts",
      "apps/web/lib/ltr.ts",
      "apps/web/components/payment",
      "apps/web/app/[locale]/(shop)", // the customers' section: /shop and /orders, with its own top bar
      "apps/web/app/[locale]/(dashboard)/dashboard/sales",
      "apps/web/e2e/shop.spec.ts", // the browser test of the shop (only when browser tests are on too)
    ],
    json: {
      "apps/api/package.json": ["dependencies.@workspace/payments"],
      "apps/worker/package.json": ["dependencies.@workspace/payments"],
      "packages/i18n/src/messages/en.json": [
        "shop",
        "orders",
        "sales",
        "dashboard.nav.shop",
        "dashboard.nav.sales",
        "errors.ORDER_CLOSED",
        "errors.PAYMENT_DECLINED",
        "errors.CARD_NO_FUNDS",
        "errors.CARD_EXPIRED",
        "errors.CARD_CVC_WRONG",
        "errors.CARD_ONLINE_CLOSED",
        "errors.CARD_ASK_BANK",
        "errors.BANK_CHECK_FAILED",
        "errors.PAYMENT_UNAVAILABLE",
        "errors.WRONG_STEP",
        "validation.FIRST_NAME_REQUIRED",
        "validation.LAST_NAME_REQUIRED",
        "validation.PHONE_INVALID",
        "validation.CITY_REQUIRED",
        "validation.ADDRESS_REQUIRED",
        "validation.BASKET_EMPTY",
        "validation.CARD_NAME_INVALID",
        "validation.CARD_NUMBER_INVALID",
        "validation.CARD_EXPIRY_INVALID",
        "validation.CARD_CVC_INVALID",
      ],
      "packages/db/package.json": ["dependencies.@workspace/contracts", ["exports", "./queries/orders"], ["exports", "./queries/payments"], ["exports", "./queries/refunds"]],
    },
    // paying needs the background worker (the sweep that asks about lost answers and sends refunds) and an admin who refunds
    requires: ["worker", "roles"],
  },
  e2e: {
    label: "Browser tests",
    hint: "Playwright: signs up, signs in and adds a todo in a real browser (and tries the shop, if payments are on)",
    paths: ["apps/web/playwright.config.ts", "apps/web/e2e"],
    json: {
      "package.json": ["scripts.test:e2e"],
      "apps/web/package.json": ["scripts.test:e2e", "devDependencies.@playwright/test"],
    },
  },
}

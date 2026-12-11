/**
 * What each OPTIONAL feature owns inside templates/full. Three ways a feature leaves a generated project:
 *   paths  whole files or folders deleted (relative to the project root)
 *   json   keys deleted from a JSON file, "a.b.c" = obj.a.b.c   (JSON has no comments, so no markers)
 *   moves  folders moved up/down (used by i18n: app/[locale]/* -> app/*)
 * Lines shared with other features are wrapped in `@feature <name>` ... `@end` markers inside the file itself
 * (see strip.ts); the marker lines are always deleted, the lines between them only when the feature is off.
 */
export type FeatureName = "roles" | "social" | "i18n" | "uploads" | "docker" | "mobile" | "worker" | "search"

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
    ],
    json: {
      "packages/db/package.json": ["scripts.make-admin", ["exports", "./queries/users"]],
      // the Users page, its menu entry and the 403 page have no words left to show
      "packages/i18n/src/messages/en.json": ["users", "dashboard.nav.users", "dashboard.forbidden"],
      "packages/i18n/src/messages/ar.json": ["users", "dashboard.nav.users", "dashboard.forbidden"],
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
      "packages/i18n/src/messages/ar.json": ["auth.verify", "auth.social"],
    },
  },
  i18n: {
    label: "Languages and RTL",
    hint: "English + Arabic, language switcher, right-to-left layout, Cairo font",
    // Deleted when the feature is OFF. The pass-through root layout goes so the real one (inside [locale]) can move up.
    paths: [
      "packages/i18n/src/messages/ar.json",
      "apps/web/components/language-switcher.tsx",
      "apps/web/app/layout.tsx",
      "apps/mobile/src/components/language-row.tsx",
      "apps/mobile/src/components/language-row.android.tsx",
    ],
    // Applied after the deletes: the CONTENTS of the first folder move into the second, then the first is removed.
    json: {
      "apps/mobile/package.json": ["dependencies.@expo-google-fonts/cairo", "dependencies.@expo/material-symbols"],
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
      "packages/i18n/src/messages/ar.json": ["files", "dashboard.nav.files"],
    },
    requires: ["worker"],
  },
  docker: {
    label: "Docker deploy",
    hint: "One Dockerfile with an image per app, an entrypoint that migrates under a lock, a release script",
    paths: ["Dockerfile", ".dockerignore", "deploy"],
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
      "packages/i18n/src/messages/ar.json": ["mobile"],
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
      "packages/contracts/src/search.ts",
      // shadcn and ReUI registry components only the Products page uses
      "packages/ui/src/components/reui",
      "packages/ui/src/components/scroll-area.tsx",
      "packages/ui/src/components/alert.tsx",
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
      "packages/i18n/src/messages/ar.json": ["products", "dashboard.nav.products"],
    },
    // The one migration drizzle-kit cannot write (it turns pg_trgm on). The template's own `drizzle` folder is never
    // copied (it holds this computer's migrations), so it waits next to it.
    installs: [["packages/db/search-migration", "packages/db/drizzle"]],
  },
}

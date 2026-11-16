import type { Messages } from "@workspace/i18n"

// Makes `t("auth.signIn.title")` type-checked: a key that is not in en.json is a compile error, not a blank on screen.
declare module "next-intl" {
  interface AppConfig {
    Messages: Messages
  }
}

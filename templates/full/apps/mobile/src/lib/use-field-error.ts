import { MIN_PASSWORD } from "@workspace/contracts"
import { useI18n } from "./i18n"

/**
 * The shared Zod schemas (packages/contracts) answer with CODES ("EMAIL_INVALID"), because a schema cannot know the
 * reader's language. This turns the error of a react-hook-form field into one sentence in the app's language.
 * The web app has the same hook (apps/web/lib/use-field-error.ts). `FormField` (components/ui.tsx) calls it for you.
 *
 * A message that is not a known code is shown as it is.
 */
export function useFieldError() {
  const { t } = useI18n()
  return (error?: { message?: string }): string | undefined => {
    const message = error?.message
    if (!message) return undefined
    const key = `validation.${message}`
    const sentence = t(key, { min: MIN_PASSWORD })
    // `t` gives the key back when there is no such message.
    return sentence === key ? message : sentence
  }
}

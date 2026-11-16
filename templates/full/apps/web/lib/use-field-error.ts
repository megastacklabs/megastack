"use client"

import { useTranslations } from "next-intl"
import { MIN_PASSWORD } from "@workspace/contracts"

/**
 * A shared Zod schema cannot know the reader's language, so its messages are CODES ("EMAIL_INVALID").
 * This turns the error of a react-hook-form field (or one a server action returned) into the language of the page:
 *
 *   const fieldError = useFieldError()
 *   <FieldError errors={[fieldError(errors.email)]} />
 *
 * A message that is not a known code (a message from somewhere else) is shown as it is.
 */
export function useFieldError() {
  const t = useTranslations("validation")
  return (error?: { message?: string }) => {
    const message = error?.message
    if (!message) return undefined
    // The key is only known at run time (it comes from a schema), so this one lookup is not type-checked.
    const known = t.has(message as never)
    const translate = t as unknown as (key: string, values: { min: number }) => string
    return { message: known ? translate(message, { min: MIN_PASSWORD }) : message }
  }
}

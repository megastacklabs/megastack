import * as z from "zod"

export const MIN_PASSWORD = 8

// A schema cannot know the reader's language, so its messages are CODES ("EMAIL_INVALID"). Each client translates
// them with the `validation` section of @workspace/i18n; the API sends them as they are in `fields`.
const email = z.string().trim().pipe(z.email("EMAIL_INVALID"))

/** Sign-in. */
export const signInBody = z.object({
  email,
  password: z.string().min(1, "PASSWORD_REQUIRED"),
})
export type SignInBody = z.infer<typeof signInBody>

export const signUpBody = z.object({
  name: z.string().trim().min(1, "NAME_REQUIRED").max(80, "NAME_TOO_LONG"),
  email,
  password: z.string().min(MIN_PASSWORD, "PASSWORD_TOO_SHORT").max(128, "PASSWORD_TOO_LONG"),
})
export type SignUpBody = z.infer<typeof signUpBody>

import * as z from "zod"

/**
 * One message per input name, from a failed parse: { title: "Write something" }.
 * The API puts it in its 400 answer, a server action returns it, and a form shows each message under its own input.
 */
export function fieldMessages(error: z.core.$ZodError): Record<string, string> {
  const fieldErrors: Record<string, string[] | undefined> = z.flattenError(error).fieldErrors
  return Object.fromEntries(Object.entries(fieldErrors).map(([name, messages]) => [name, messages?.[0] ?? ""]))
}

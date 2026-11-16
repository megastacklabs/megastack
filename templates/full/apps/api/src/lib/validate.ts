import { zValidator } from "@hono/zod-validator"
import type { ValidationTargets } from "hono"
import type * as z from "zod"
import { ErrorCode, fieldMessages } from "@workspace/contracts"

/**
 * `zValidator` with ONE failure shape for every route: 400 { code: "VALIDATION_FAILED", fields: { title: "message" } },
 * so a client can put each message under its own input.
 */
export const validate = <Target extends keyof ValidationTargets, Schema extends z.ZodType>(target: Target, schema: Schema) =>
  zValidator(target, schema, (result, c) => {
    if (result.success) return
    return c.json({ code: ErrorCode.VALIDATION_FAILED, fields: fieldMessages(result.error) }, 400)
  })

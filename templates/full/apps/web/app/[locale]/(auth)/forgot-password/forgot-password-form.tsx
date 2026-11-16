"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { Link } from "@/i18n/navigation"
import { authClient } from "@/lib/auth-client"
import { useFieldError } from "@/lib/use-field-error"

const body = z.object({ email: z.string().trim().pipe(z.email("EMAIL_INVALID")) })
type Body = z.infer<typeof body>

export function ForgotPasswordForm() {
  const t = useTranslations("auth.forgot")
  const common = useTranslations("common")
  const fieldError = useFieldError()
  const [sent, setSent] = useState(false)
  const form = useForm<Body>({ resolver: zodResolver(body), defaultValues: { email: "" } })

  async function onSubmit({ email }: Body) {
    await authClient.requestPasswordReset({ email, redirectTo: `${window.location.origin}/reset-password` })
    // Always the same answer: nobody learns which addresses have an account.
    setSent(true)
  }

  const { errors, isSubmitting } = form.formState

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{sent ? t("sent") : t("prompt")}</CardDescription>
      </CardHeader>
      <CardContent>
        {sent ? (
          <Link href="/login" className="text-muted-foreground text-sm underline-offset-4 hover:underline">
            {common("backToSignIn")}
          </Link>
        ) : (
          <form method="post" onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup>
              <Field data-invalid={!!errors.email}>
                <FieldLabel htmlFor="email">{t("email")}</FieldLabel>
                <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...form.register("email")} />
                <FieldError errors={[fieldError(errors.email)]} />
              </Field>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t("submitting") : t("submit")}
              </Button>
            </FieldGroup>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

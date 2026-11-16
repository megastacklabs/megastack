"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { MIN_PASSWORD } from "@workspace/contracts"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { Link, useRouter } from "@/i18n/navigation"
import { authClient } from "@/lib/auth-client"
import { useFieldError } from "@/lib/use-field-error"

const body = z.object({
  password: z.string().min(MIN_PASSWORD, "PASSWORD_TOO_SHORT").max(128, "PASSWORD_TOO_LONG"),
})
type Body = z.infer<typeof body>

export function ResetPasswordForm({ token }: { token: string }) {
  const t = useTranslations("auth.reset")
  const fieldError = useFieldError()
  const router = useRouter()
  const [message, setMessage] = useState<string | null>(null)
  const form = useForm<Body>({ resolver: zodResolver(body), defaultValues: { password: "" } })

  async function onSubmit({ password }: Body) {
    setMessage(null)
    const { error } = await authClient.resetPassword({ newPassword: password, token })
    if (error) {
      setMessage(t("expired"))
      return
    }
    router.push("/login")
  }

  if (!token) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("invalidTitle")}</CardTitle>
          <CardDescription>
            <Link href="/forgot-password" className="underline-offset-4 hover:underline">
              {t("askNew")}
            </Link>
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const { errors, isSubmitting } = form.formState

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description", { min: MIN_PASSWORD })}</CardDescription>
      </CardHeader>
      <CardContent>
        <form method="post" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.password}>
              <FieldLabel htmlFor="password">{t("label")}</FieldLabel>
              <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...form.register("password")} />
              <FieldError errors={[fieldError(errors.password)]} />
            </Field>
            {message && (
              <p role="alert" className="text-destructive text-sm">
                {message}
              </p>
            )}
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t("submitting") : t("submit")}
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}

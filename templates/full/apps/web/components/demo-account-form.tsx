"use client"

import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useLocale, useTranslations } from "next-intl"
import { useForm } from "react-hook-form"
import { DEMO_ACCOUNT_MINUTES, demoAccountInput, type DemoAccountInput } from "@workspace/contracts"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { useFieldError } from "@/lib/use-field-error"

/** The demo site's way in: a visitor types their address and gets a sign-in of their own by email. */
export function DemoAccountForm() {
  const t = useTranslations("demo.form")
  const errors = useTranslations("errors")
  const fieldError = useFieldError()
  const locale = useLocale() as DemoAccountInput["locale"]
  const [message, setMessage] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const form = useForm<DemoAccountInput>({ resolver: zodResolver(demoAccountInput), defaultValues: { email: "", locale } })

  async function onSubmit(values: DemoAccountInput) {
    setMessage(null)
    // from the browser, not a server action: the API counts the visitor's own address
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/v1/demo/accounts`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    }).catch(() => null)
    if (response?.ok) return setSent(true)
    const code = ((await response?.json().catch(() => null)) as { code?: string } | null)?.code
    setMessage(code && errors.has(code as never) ? errors(code as never) : errors("UNKNOWN"))
  }

  const { errors: invalid, isSubmitting } = form.formState

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("intro", { minutes: DEMO_ACCOUNT_MINUTES })}</CardDescription>
      </CardHeader>
      <CardContent>
        {sent ? (
          <Alert role="status">
            <AlertDescription>{t("sent")}</AlertDescription>
          </Alert>
        ) : (
          <form method="post" onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup>
              <Field data-invalid={!!invalid.email}>
                <FieldLabel htmlFor="demo-email">{t("email")}</FieldLabel>
                <Input id="demo-email" type="email" autoComplete="email" aria-invalid={!!invalid.email} {...form.register("email")} />
                <FieldError errors={[fieldError(invalid.email)]} />
              </Field>
              {message && (
                <p role="alert" className="text-destructive text-sm">
                  {message}
                </p>
              )}
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t("sending") : t("submit")}
              </Button>
              <p className="text-muted-foreground text-sm">{t("notice")}</p>
            </FieldGroup>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { signInBody, type SignInBody } from "@workspace/contracts"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { Link, useRouter } from "@/i18n/navigation"
import { authClient } from "@/lib/auth-client"
import { useFieldError } from "@/lib/use-field-error"
// @feature social
import { SocialButtons } from "@/components/social-buttons"
// @end

type Props = {
  next: string
  // @feature social
  providers: string[]
  // @end
}

export function LoginForm({
  next,
  // @feature social
  providers,
  // @end
}: Props) {
  const t = useTranslations("auth.signIn")
  const fieldError = useFieldError()
  const router = useRouter()
  const [message, setMessage] = useState<string | null>(null)
  const form = useForm<SignInBody>({
    resolver: zodResolver(signInBody),
    defaultValues: { email: "", password: "" },
  })

  async function onSubmit(values: SignInBody) {
    setMessage(null)
    const { error } = await authClient.signIn.email(values)
    if (error) {
      // @feature social
      // Signed up but never confirmed: send a code and show the code step.
      if (error.status === 403) {
        router.push(`/verify?email=${encodeURIComponent(values.email)}`)
        return
      }
      // @end
      setMessage(error.status === 403 ? t("confirmFirst") : t("mismatch"))
      return
    }
    router.push(next)
    router.refresh()
  }

  const { errors, isSubmitting } = form.formState

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* @feature social */}
        <SocialButtons providers={providers} next={next} />
        {/* @end */}
        {/* method="post": before React is ready a press would otherwise submit a GET form and put the
            password in the page address (browser history, server logs, analytics). */}
        <form method="post" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.email}>
              <FieldLabel htmlFor="email">{t("email")}</FieldLabel>
              <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...form.register("email")} />
              <FieldError errors={[fieldError(errors.email)]} />
            </Field>
            <Field data-invalid={!!errors.password}>
              <FieldLabel htmlFor="password">{t("password")}</FieldLabel>
              <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!errors.password} {...form.register("password")} />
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
            <div className="text-muted-foreground flex justify-between text-sm">
              <Link href="/forgot-password" className="underline-offset-4 hover:underline">
                {t("forgot")}
              </Link>
              <Link href="/signup" className="underline-offset-4 hover:underline">
                {t("create")}
              </Link>
            </div>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}

"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { signUpBody, type SignUpBody } from "@workspace/contracts"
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
  // @feature social
  providers: string[]
  // @end
}

export function SignupForm({
  // @feature social
  providers,
  // @end
}: Props) {
  const t = useTranslations("auth.signUp")
  const fieldError = useFieldError()
  const router = useRouter()
  // @feature !social
  const common = useTranslations("common")
  const [sentTo, setSentTo] = useState<string | null>(null)
  // @end
  const [message, setMessage] = useState<string | null>(null)
  const form = useForm<SignUpBody>({
    resolver: zodResolver(signUpBody),
    defaultValues: { name: "", email: "", password: "" },
  })

  async function onSubmit(values: SignUpBody) {
    setMessage(null)
    const { error } = await authClient.signUp.email({
      ...values,
      // Where the emailed link brings the person back to, once the address is confirmed.
      callbackURL: `${window.location.origin}/dashboard`,
    })
    if (error) {
      setMessage(t("failed"))
      return
    }
    // The same answer whether or not the address already had an account: nobody learns who is registered.
    // @feature social
    // A 6-digit code was emailed: ask for it.
    router.push(`/verify?email=${encodeURIComponent(values.email)}&sent=1`)
    return
    // @end
    // @feature !social
    // eslint-disable-next-line no-unreachable
    setSentTo(values.email)
    // @end
  }

  // @feature !social
  if (sentTo) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("checkEmailTitle")}</CardTitle>
          <CardDescription>{t("checkEmailLink", { email: sentTo })}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/login" className="text-muted-foreground text-sm underline-offset-4 hover:underline">
            {common("backToSignIn")}
          </Link>
        </CardContent>
      </Card>
    )
  }
  // @end

  const { errors, isSubmitting } = form.formState

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* @feature social */}
        <SocialButtons providers={providers} next="/dashboard" />
        {/* @end */}
        <form method="post" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="name">{t("name")}</FieldLabel>
              <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...form.register("name")} />
              <FieldError errors={[fieldError(errors.name)]} />
            </Field>
            <Field data-invalid={!!errors.email}>
              <FieldLabel htmlFor="email">{t("email")}</FieldLabel>
              <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...form.register("email")} />
              <FieldError errors={[fieldError(errors.email)]} />
            </Field>
            <Field data-invalid={!!errors.password}>
              <FieldLabel htmlFor="password">{t("password")}</FieldLabel>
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
            <p className="text-muted-foreground text-sm">
              {t("haveAccount")}{" "}
              <Link href="/login" className="underline-offset-4 hover:underline">
                {t("signInLink")}
              </Link>
            </p>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}

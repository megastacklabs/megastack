"use client"

import { useEffect, useRef, useState } from "react"
import { useTranslations } from "next-intl"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { asciiDigits } from "@workspace/contracts"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@workspace/ui/components/input-otp"
import { Link, useRouter } from "@/i18n/navigation"
import { authClient } from "@/lib/auth-client"

const CODE_LENGTH = 6
const RESEND_AFTER_SECONDS = 30

const codeForm = z.object({ code: z.string().length(CODE_LENGTH).regex(/^[0-9]+$/) })
type CodeForm = z.infer<typeof codeForm>

export function VerifyCodeForm({ email, alreadySent }: { email: string; alreadySent: boolean }) {
  const t = useTranslations("auth.verify")
  const common = useTranslations("common")
  const router = useRouter()
  const [message, setMessage] = useState<string | null>(null)
  // The server refused the last code: the cells stay red until the next digit is typed.
  const [refused, setRefused] = useState(false)
  const form = useForm<CodeForm>({ resolver: zodResolver(codeForm), defaultValues: { code: "" } })
  const code = form.watch("code")
  const pending = form.formState.isSubmitting
  const [wait, setWait] = useState(alreadySent ? RESEND_AFTER_SECONDS : 0)

  async function send() {
    setMessage(null)
    const { error } = await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" })
    if (error) setMessage(t("sendFailed"))
    else setWait(RESEND_AFTER_SECONDS)
  }

  // Arriving from a refused sign-in (not from sign-up): nothing was sent yet, so send one. The ref stops
  // React's development double-run from sending two.
  const started = useRef(false)
  useEffect(() => {
    if (alreadySent || started.current) return
    started.current = true
    void send()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (wait <= 0) return
    const id = setTimeout(() => setWait((s) => s - 1), 1000)
    return () => clearTimeout(id)
  }, [wait])

  // The boxes are disabled while a code is being checked, which drops their focus. After a refusal put the cursor
  // back, so the person can type the next code at once instead of clicking first.
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!pending && message) inputRef.current?.focus()
  }, [pending, message])

  const verify = form.handleSubmit(async (values) => {
    setMessage(null)
    // Confirms the address and signs the person in (autoSignInAfterVerification on the API).
    const { error } = await authClient.emailOtp.verifyEmail({ email, otp: values.code })
    if (error) {
      setRefused(true)
      form.reset({ code: "" })
      // 429 is the rate limit, not a wrong code: say so, or the person keeps retyping a good code.
      setMessage(error.status === 429 ? t("tooMany") : t("wrong"))
      return
    }
    router.push("/dashboard")
    router.refresh()
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("sent", { length: CODE_LENGTH, email })}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* The digits are always left-to-right, also on a right-to-left page. */}
        <div dir="ltr" className="w-full">
          <Controller
            control={form.control}
            name="code"
            render={({ field }) => (
              <InputOTP
                ref={inputRef}
                maxLength={CODE_LENGTH}
                value={field.value}
                // An Arabic or Persian keyboard types "٠١٢٣": the form keeps 0-9.
                onChange={(value) => {
                  setRefused(false)
                  field.onChange(asciiDigits(value))
                }}
                onBlur={field.onBlur}
                onComplete={() => verify()}
                disabled={pending}
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                aria-label={t("codeLabel")}
                aria-invalid={refused || undefined}
              >
                <InputOTPGroup>
                  {Array.from({ length: CODE_LENGTH }, (_, i) => (
                    <InputOTPSlot key={i} index={i} />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            )}
          />
        </div>
        {message && (
          <p role="alert" className="text-destructive text-sm">
            {message}
          </p>
        )}
{/* No Confirm button: the last digit sends the code (onComplete above). */}
        {pending && (
          <p role="status" className="text-muted-foreground text-center text-sm">
            {t("checking")}
          </p>
        )}
        <div className="text-muted-foreground flex items-center justify-between text-sm">
          <button type="button" className="underline-offset-4 hover:underline disabled:no-underline disabled:opacity-60" disabled={wait > 0} onClick={send}>
            {wait > 0 ? t("resendIn", { seconds: wait }) : t("resend")}
          </button>
          <Link href="/login" className="underline-offset-4 hover:underline">
            {common("backToSignIn")}
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}

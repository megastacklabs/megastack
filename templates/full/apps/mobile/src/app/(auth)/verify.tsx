import { useEffect, useRef, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import * as Haptics from "expo-haptics"
import { useLocalSearchParams, useRouter } from "expo-router"
import { useForm } from "react-hook-form"
import * as z from "zod"
import { asciiDigits } from "@workspace/contracts"
import { ErrorText, FormCodeField, LinkButton, Screen, Txt } from "@/components/ui"
import { authClient } from "@/lib/auth-client"
import { useI18n } from "@/lib/i18n"

const CODE_LENGTH = 6
const RESEND_AFTER_SECONDS = 30

const codeForm = z.object({ code: z.string().length(CODE_LENGTH).regex(/^[0-9]+$/) })
type CodeForm = z.infer<typeof codeForm>

/**
 * What the code field keeps as you type: digits only, as 0-9. `asciiDigits` FIRST: an iPhone in Arabic types "٠١٢٣",
 * which `\D` would throw away (every digit typed would vanish).
 */
const onlyDigits = (text: string) => asciiDigits(text).replace(/\D/g, "").slice(0, CODE_LENGTH)

/**
 * The 6-digit code from the email. Reached from sign-up (a code was just sent: `sent=1`) or from a refused sign-in
 * of an unconfirmed account (nothing was sent yet, so this screen sends one).
 */
export default function Verify() {
  const { t } = useI18n()
  const router = useRouter()
  const { email, sent } = useLocalSearchParams<{ email: string; sent?: string }>()
  const [message, setMessage] = useState<string | null>(null)
  // The server refused the last code: the cells turn red until the next digit is typed.
  const [refused, setRefused] = useState(false)
  const [wait, setWait] = useState(sent ? RESEND_AFTER_SECONDS : 0)
  const { control, handleSubmit, watch, reset, formState } = useForm<CodeForm>({
    resolver: zodResolver(codeForm),
    defaultValues: { code: "" },
  })
  const code = watch("code")

  async function send() {
    setMessage(null)
    const { error } = await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" })
    if (error) setMessage(t("auth.verify.sendFailed"))
    else setWait(RESEND_AFTER_SECONDS)
  }

  // The ref stops React's development double-run from sending two codes.
  const started = useRef(false)
  useEffect(() => {
    if (sent || started.current) return
    started.current = true
    void send()
    // Runs once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (wait <= 0) return
    const id = setTimeout(() => setWait((seconds) => seconds - 1), 1000)
    return () => clearTimeout(id)
  }, [wait])

  const submit = handleSubmit(async (values) => {
    setMessage(null)
    // Confirms the address AND signs the person in (autoSignInAfterVerification on the API): the root layout then
    // shows the todos.
    const { error } = await authClient.emailOtp.verifyEmail({ email, otp: values.code })
    // A haptic goes WITH what the screen shows (the todos appear / the cells turn red), never instead of it.
    if (!error) return void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    setRefused(true)
    reset({ code: "" })
    // 429 is the rate limit, not a wrong code: say so, or the person keeps retyping a good code.
    setMessage(t(error.status === 429 ? "auth.verify.tooMany" : "auth.verify.wrong"))
  })

  // The sixth digit sends the code by itself.
  useEffect(() => {
    if (code.length > 0) setRefused(false)
    // Not while a check is running: the input stays live then, and one code must not be sent twice.
    if (code.length === CODE_LENGTH && !formState.isSubmitting) void submit()
    // Only the code decides; `submit` is a new function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])

  return (
    <Screen>
      <Txt>{t("auth.verify.sent", { length: CODE_LENGTH, email })}</Txt>
      <FormCodeField
        control={control}
        name="code"
        label={t("auth.verify.codeLabel")}
        length={CODE_LENGTH}
        transform={onlyDigits}
        invalid={refused}
        busy={formState.isSubmitting}
        autoFocus
      />
      <ErrorText>{message}</ErrorText>
      {/* No Confirm button: the last digit sends the code (the effect above). This line says it is being checked. */}
      {formState.isSubmitting ? <Txt style={{ textAlign: "center", color: "#52525b" }}>{t("auth.verify.checking")}</Txt> : null}
      <LinkButton
        title={wait > 0 ? t("auth.verify.resendIn", { seconds: wait }) : t("auth.verify.resend")}
        onPress={send}
        disabled={wait > 0}
      />
      <LinkButton title={t("common.backToSignIn")} onPress={() => router.replace("/sign-in")} />
    </Screen>
  )
}

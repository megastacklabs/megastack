import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useRouter } from "expo-router"
import { useForm } from "react-hook-form"
import { signInBody, type SignInBody } from "@workspace/contracts"
import { Button, ErrorText, FormField, LanguageSwitch, LinkButton, Screen, Txt } from "@/components/ui"
import { authClient } from "@/lib/auth-client"
import { useI18n } from "@/lib/i18n"

export default function SignIn() {
  const { t } = useI18n()
  const router = useRouter()
  const [message, setMessage] = useState<string | null>(null)
  // react-hook-form + the schema the web form and the API use.
  const { control, handleSubmit, formState } = useForm<SignInBody>({
    resolver: zodResolver(signInBody),
    defaultValues: { email: "", password: "" },
  })

  const submit = handleSubmit(async (values) => {
    setMessage(null)
    const { error } = await authClient.signIn.email(values)
    // No error: the root layout sees the session and shows the todos.
    if (!error) return
    // @feature social
    // 403 = signed up but never confirmed: the code screen sends a code and asks for it.
    if (error.status === 403) return router.push({ pathname: "/verify", params: { email: values.email } })
    // @end
    setMessage(t(error.status === 403 ? "auth.signIn.confirmFirst" : "auth.signIn.mismatch"))
  })

  return (
    <Screen>
      <Txt>{t("auth.signIn.description")}</Txt>
      <FormField
        control={control}
        name="email"
        label={t("auth.signIn.email")}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
      />
      <FormField
        control={control}
        name="password"
        label={t("auth.signIn.password")}
        secureTextEntry
        autoComplete="current-password"
        onSubmitEditing={() => submit()}
      />
      <ErrorText>{message}</ErrorText>
      <Button
        title={t(formState.isSubmitting ? "auth.signIn.submitting" : "auth.signIn.submit")}
        onPress={() => submit()}
        disabled={formState.isSubmitting}
      />
      <LinkButton title={t("auth.signIn.create")} onPress={() => router.push("/sign-up")} />
      <LanguageSwitch />
    </Screen>
  )
}

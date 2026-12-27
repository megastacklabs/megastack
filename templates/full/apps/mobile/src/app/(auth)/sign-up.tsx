import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import * as Linking from "expo-linking"
import { useRouter } from "expo-router"
import { useForm } from "react-hook-form"
import { signUpBody, type SignUpBody } from "@workspace/contracts"
// @feature demo
import { DemoAccountForm } from "@/components/demo-account-form"
import { useDemoSite } from "@/lib/demo"
// @end
import { Button, ErrorText, FormField, LinkButton, Screen, Txt } from "@/components/ui"
import { authClient } from "@/lib/auth-client"
import { useI18n } from "@/lib/i18n"

export default function SignUp() {
  const { t } = useI18n()
  const router = useRouter()
  // @feature demo
  const demo = useDemoSite()
  // @end
  const [message, setMessage] = useState<string | null>(null)
  // @feature !social
  const [sentTo, setSentTo] = useState<string | null>(null)
  // @end
  const { control, handleSubmit, formState } = useForm<SignUpBody>({
    resolver: zodResolver(signUpBody),
    defaultValues: { name: "", email: "", password: "" },
  })

  const submit = handleSubmit(async (values) => {
    setMessage(null)
    const { error } = await authClient.signUp.email({
      ...values,
      // Where an emailed link leads once the address is confirmed: back into this app.
      callbackURL: Linking.createURL("/"),
    })
    // @feature demo
    if (error?.code === "DEMO_SITE") return setMessage(t("auth.signUp.demoSite"))
    // @end
    if (error) return setMessage(t("auth.signUp.failed"))
    // The same answer whether or not the address already had an account: nobody learns who is registered.
    // @feature social
    // A 6-digit code was emailed: ask for it.
    return router.replace({ pathname: "/verify", params: { email: values.email, sent: "1" } })
    // @end
    // @feature !social
    setSentTo(values.email)
    // @end
  })

  // @feature demo
  // Nobody signs up on a demo site: a visitor gets a sign-in by email instead.
  if (demo) {
    return (
      <Screen>
        <DemoAccountForm />
        <LinkButton title={t("auth.signUp.signInLink")} onPress={() => router.replace("/sign-in")} />
      </Screen>
    )
  }
  // @end

  // @feature !social
  // A link was emailed. Pressing it confirms the address; then the person signs in here.
  if (sentTo) {
    return (
      <Screen>
        <Txt bold>{t("auth.signUp.checkEmailTitle")}</Txt>
        <Txt>{t("auth.signUp.checkEmailLink", { email: sentTo })}</Txt>
        <LinkButton title={t("common.backToSignIn")} onPress={() => router.replace("/sign-in")} />
      </Screen>
    )
  }
  // @end

  return (
    <Screen>
      <Txt>{t("auth.signUp.description")}</Txt>
      <FormField control={control} name="name" label={t("auth.signUp.name")} autoComplete="name" />
      <FormField
        control={control}
        name="email"
        label={t("auth.signUp.email")}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
      />
      <FormField
        control={control}
        name="password"
        label={t("auth.signUp.password")}
        secureTextEntry
        autoComplete="new-password"
        onSubmitEditing={() => submit()}
      />
      <ErrorText>{message}</ErrorText>
      <Button
        title={t(formState.isSubmitting ? "auth.signUp.submitting" : "auth.signUp.submit")}
        onPress={() => submit()}
        disabled={formState.isSubmitting}
      />
      <LinkButton title={`${t("auth.signUp.haveAccount")} ${t("auth.signUp.signInLink")}`} onPress={() => router.replace("/sign-in")} />
    </Screen>
  )
}

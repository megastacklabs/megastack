import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { DEMO_ACCOUNT_MINUTES, demoAccountInput, type DemoAccountInput } from "@workspace/contracts"
import { Button, ErrorText, FormField, Txt } from "@/components/ui"
import { useDemoAccounts } from "@/lib/demo"
import { useI18n } from "@/lib/i18n"

/** The demo site's way in, as on the website: type an address, get a sign-in of your own by email. */
export function DemoAccountForm() {
  const { t, locale } = useI18n()
  const request = useDemoAccounts()
  const { control, handleSubmit } = useForm<DemoAccountInput>({ resolver: zodResolver(demoAccountInput), defaultValues: { email: "", locale } })
  // the app's language now, not the one the form started with
  const submit = handleSubmit(({ email }) => request.mutate({ email, locale }))

  if (request.isSuccess) return <Txt>{t("demo.form.sent")}</Txt>

  return (
    <>
      <Txt bold>{t("demo.form.title")}</Txt>
      <Txt>{t("demo.form.intro", { minutes: DEMO_ACCOUNT_MINUTES })}</Txt>
      <FormField
        control={control}
        name="email"
        label={t("demo.form.email")}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        onSubmitEditing={() => submit()}
      />
      <ErrorText>{request.error ? t(`errors.${request.error.message}`) : null}</ErrorText>
      <Button title={t(request.isPending ? "demo.form.sending" : "demo.form.submit")} onPress={() => submit()} disabled={request.isPending} />
      <Txt>{t("demo.form.notice")}</Txt>
    </>
  )
}

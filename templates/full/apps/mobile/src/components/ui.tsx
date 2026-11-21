import type { ReactNode } from "react"
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type TextProps, type ViewProps } from "react-native"
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form"
import { localeNames, locales } from "@workspace/i18n"
// @feature social
import { CodeInput } from "@/components/code-input"
// @end
import { fontFamily } from "@/lib/fonts"
import { useI18n } from "@/lib/i18n"
import { useFieldError } from "@/lib/use-field-error"

/**
 * The few building blocks every screen uses. They exist because the FONT (see lib/fonts.ts) must be applied to every
 * piece of text, and nobody remembers to do that by hand. The DIRECTION needs nothing here: React Native mirrors the
 * whole app in Arabic (lib/i18n.tsx).
 */

/** The header of every Stack: `<Stack screenOptions={headerOptions(rtl)}>`. iOS's own back button and swipe back. */
export function headerOptions(rtl: boolean) {
  return {
    // iOS 26+ makes the header see-through by default and the screen slides under it.
    headerTransparent: false,
    headerTitleAlign: "center" as const,
    headerTitleStyle: { fontFamily: fontFamily(rtl, true) },
  }
}

/** The root of a screen: the padding and the background every screen shares. */
export function Screen({ style, ...props }: ViewProps) {
  return <View {...props} style={[styles.screen, style]} />
}

/**
 * Text in the right font. `bold` instead of `fontWeight` (Android ignores fontWeight with a custom font).
 * `textAlign: "left"` means "the side where reading starts": in Arabic React Native turns it into the right side.
 */
export function Txt({ bold, style, ...props }: TextProps & { bold?: boolean }) {
  const { rtl } = useI18n()
  return <Text {...props} style={[styles.text, { fontFamily: fontFamily(rtl, bold), textAlign: "left" }, style]} />
}

/** A labelled input with its error underneath. */
export function Field({ label, error, style, ...props }: TextInputProps & { label: string; error?: string }) {
  const { rtl } = useI18n()
  return (
    <View style={styles.field}>
      <Txt bold style={styles.label}>
        {label}
      </Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#a1a1aa"
        {...props}
        style={[styles.input, { fontFamily: fontFamily(rtl), textAlign: "left" }, !!error && styles.inputInvalid, style]}
      />
      {error ? <Txt style={styles.error}>{error}</Txt> : null}
    </View>
  )
}

/**
 * A `Field` owned by a react-hook-form form. EVERY form input goes through this:
 *
 *   const { control, handleSubmit } = useForm<SignInBody>({ resolver: zodResolver(signInBody), defaultValues })
 *   <FormField control={control} name="email" label={t("auth.signIn.email")} keyboardType="email-address" />
 *
 * The error under the input is the schema's message, translated. `transform` changes what is typed before the form
 * keeps it (a digits field passes `asciiDigits`: an Arabic keyboard types "٠١٢٣", not "0123").
 *
 * The input is React Native's own TextInput on purpose. On an iPhone in a right-to-left language, the SwiftUI text
 * field of `@expo/ui` draws NOTHING while its text is digits only: do not swap it in for a code or a phone number.
 */
export function FormField<Values extends FieldValues>({
  control,
  name,
  transform,
  ...props
}: Omit<TextInputProps, "value" | "onChangeText" | "onBlur"> & {
  control: Control<Values>
  name: FieldPath<Values>
  label: string
  transform?: (text: string) => string
}) {
  const fieldError = useFieldError()
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field
          {...props}
          value={field.value ?? ""}
          onBlur={field.onBlur}
          onChangeText={(text) => field.onChange(transform ? transform(text) : text)}
          error={fieldError(fieldState.error)}
        />
      )}
    />
  )
}

export function Button({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      style={[styles.button, disabled && styles.disabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
    >
      <Txt bold style={styles.buttonText}>
        {title}
      </Txt>
    </Pressable>
  )
}

/** A quiet text button: "Create an account", "Sign out". */
export function LinkButton({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={8} accessibilityRole="button" style={disabled && styles.disabled}>
      <Txt style={styles.link}>{title}</Txt>
    </Pressable>
  )
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? (
    <Txt accessibilityRole="alert" style={styles.error}>
      {children}
    </Txt>
  ) : null
}

/** One button per OTHER language, named in that language. Draws nothing when the app has one language. */
export function LanguageSwitch() {
  const { locale, setLocale, needsRestart, t } = useI18n()
  return (
    <View style={styles.languages}>
      {locales
        .filter((other) => other !== locale)
        .map((other) => (
          <LinkButton key={other} title={localeNames[other] ?? other} onPress={() => setLocale(other)} />
        ))}
      {needsRestart ? <Txt style={styles.hint}>{t("mobile.restartHint")}</Txt> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 20, gap: 14, backgroundColor: "#fff" },
  text: { fontSize: 16, color: "#18181b" },
  field: { gap: 6 },
  label: { fontSize: 14 },
  input: { borderWidth: 1, borderColor: "#d4d4d8", borderRadius: 8, padding: 12, fontSize: 16, color: "#18181b" },
  inputInvalid: { borderColor: "#b91c1c" },
  error: { color: "#b91c1c", fontSize: 14 },
  button: { backgroundColor: "#18181b", borderRadius: 8, padding: 14, alignItems: "center" },
  buttonText: { color: "#fff", textAlign: "center" },
  disabled: { opacity: 0.5 },
  link: { color: "#52525b", textAlign: "center", paddingVertical: 6 },
  languages: { alignItems: "center", gap: 8 },
  hint: { color: "#71717a", fontSize: 14, textAlign: "center" },
})

// @feature social
/**
 * The cell-per-digit code input (`CodeInput`), owned by a react-hook-form form: the label above, the cells, and the
 * field's translated error underneath. `transform` is where a caller folds Arabic digits and drops anything else.
 */
export function FormCodeField<Values extends FieldValues>({
  control,
  name,
  label,
  length,
  transform,
  invalid,
  busy,
  autoFocus,
}: {
  control: Control<Values>
  name: FieldPath<Values>
  label: string
  length: number
  transform?: (text: string) => string
  /** Paint the cells as wrong (a code the server refused), on top of the form's own validation. */
  invalid?: boolean
  /** The code is being checked: the cells dim. */
  busy?: boolean
  autoFocus?: boolean
}) {
  const fieldError = useFieldError()
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const error = fieldError(fieldState.error)
        return (
          <View style={styles.field}>
            <Txt bold style={styles.label}>
              {label}
            </Txt>
            <CodeInput
              value={field.value ?? ""}
              onChangeText={(text) => field.onChange(transform ? transform(text) : text)}
              onBlur={field.onBlur}
              length={length}
              label={label}
              invalid={invalid || !!error}
              busy={busy}
              autoFocus={autoFocus}
            />
            {error ? <Txt style={styles.error}>{error}</Txt> : null}
          </View>
        )
      }}
    />
  )
}
// @end

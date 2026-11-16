import { useEffect, useRef } from "react"
import { Platform, StyleSheet, Text, View, type TextInput } from "react-native"
import { CodeField, Cursor, useClearByFocusCell } from "react-native-confirmation-code-field"
import { fontFamily } from "@/lib/fonts"
import { useI18n } from "@/lib/i18n"

/**
 * A code typed one digit per cell (the 6-digit code from an email).
 *
 *   <CodeInput value={code} onChangeText={setCode} length={6} label="Code from the email" />
 *
 * In a form, use `FormCodeField` (components/ui.tsx), which connects this to react-hook-form.
 *
 * How it works: `react-native-confirmation-code-field` keeps ONE invisible React Native TextInput on top of the cells
 * and we draw each digit ourselves. That is deliberate:
 *  - the keyboard, paste and the code the phone suggests above the keyboard all work as in a normal input;
 *  - the digits are drawn by `Text`, so the iPhone bug where a native text field shows nothing while it holds only
 *    digits in a right-to-left language cannot happen here.
 *
 * The cells always run left to right, also in Arabic: a code is read left to right in every language.
 * The four states: empty (quiet border), focused (strong border + caret), filled (the digit), invalid (red border).
 */
export function CodeInput({
  value,
  onChangeText,
  onBlur,
  length,
  label,
  invalid = false,
  busy = false,
  autoFocus = false,
}: {
  value: string
  onChangeText: (text: string) => void
  onBlur?: () => void
  length: number
  /** Read by screen readers: the cells themselves are hidden from them. */
  label: string
  invalid?: boolean
  /** The code is being checked: the cells dim. The input is NOT disabled: a disabled input drops the keyboard focus,
   *  and after a wrong code the person would have to tap before typing again. */
  busy?: boolean
  autoFocus?: boolean
}) {
  const { rtl } = useI18n()
  // Typed as the library's `ref` prop wants it. React Native's type for a TextInput used this way does not list the
  // instance methods, hence the narrow `focus` shape in the effect below.
  const input = useRef<TextInput>(null)
  // Tapping a filled cell clears from that cell on, so a wrong digit is fixed with one tap.
  const [clearByCell, cellOnLayout] = useClearByFocusCell({ value, setValue: onChangeText })

  // A wrong code empties the cells: make sure the cursor is there so the next code can be typed at once.
  useEffect(() => {
    if (!invalid) return
    // A moment later, not at once: on Android the focus leaves the input while the screen redraws for the error
    // (it lands on the next button), and a focus asked for in the same frame is lost with it.
    const id = setTimeout(() => (input.current as { focus?: () => void } | null)?.focus?.(), 100)
    return () => clearTimeout(id)
  }, [invalid])

  return (
    <CodeField
      ref={input}
      {...clearByCell}
      value={value}
      onChangeText={onChangeText}
      onBlur={onBlur}
      cellCount={length}
      autoFocus={autoFocus}
      accessibilityLabel={label}
      keyboardType="number-pad"
      textContentType="oneTimeCode"
      // iPhone offers the code from Mail / Messages. On Android the same hint can swap the number pad for a full keyboard.
      autoComplete={Platform.OS === "ios" ? "one-time-code" : "off"}
      rootStyle={[styles.root, busy && styles.busy]}
      renderCell={({ index, symbol, isFocused }) => (
        <View
          key={index}
          onLayout={cellOnLayout(index)}
          // The real input (above) is what a screen reader reads.
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[styles.cell, isFocused && styles.focused, invalid && styles.invalid]}
        >
          <Text style={[styles.digit, { fontFamily: fontFamily(rtl, true) }]}>{symbol || (isFocused ? <Cursor /> : null)}</Text>
        </View>
      )}
    />
  )
}

const styles = StyleSheet.create({
  // "ltr" here, whatever the app's language: the first digit is always the leftmost cell.
  root: { direction: "ltr", flexDirection: "row", justifyContent: "center", gap: 8 },
  busy: { opacity: 0.5 },
  cell: {
    flex: 1,
    maxWidth: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 12,
    backgroundColor: "#fafafa",
  },
  // Thicker AND darker: the state must not depend on colour alone.
  focused: { borderWidth: 2, borderColor: "#18181b", backgroundColor: "#fff" },
  invalid: { borderColor: "#b91c1c" },
  digit: { fontSize: 22, color: "#18181b", textAlign: "center", fontVariant: ["tabular-nums"] },
})

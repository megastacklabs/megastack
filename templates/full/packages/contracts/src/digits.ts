/**
 * Digits typed on an Arabic or Persian keyboard are not "0-9": an iPhone in Arabic types "٠١٢٣" (Arabic-Indic) and a
 * Persian keyboard "۰۱۲۳". They look right to the person and fail every `\d`, `Number()` and database check.
 * Pass anything that should be digits (a code, a phone, a quantity) through this before you check or send it.
 *
 *   asciiDigits("٠١٢٣٤٥")  ->  "012345"
 */
export function asciiDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
}

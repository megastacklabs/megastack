/**
 * Money is an exact decimal: a string everywhere ("79.90"), whole kurus (bigint) while adding up. Never `Number()`:
 * a float cannot hold 0.1, and totals must match to the kurus.
 */

export function toKurus(value: string): bigint {
  const parts = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value)
  if (!parts) throw new Error(`Not an amount: "${value}"`)
  return BigInt(parts[1]!) * 100n + BigInt((parts[2] ?? "").padEnd(2, "0"))
}

export function fromKurus(value: bigint): string {
  const size = value < 0n ? -value : value
  return `${value < 0n ? "-" : ""}${size / 100n}.${String(size % 100n).padStart(2, "0")}`
}

/** "1500.00" as the page's language writes Turkish lira. Draw it inside `<bdi dir="ltr">`. */
export function formatPrice(value: string, locale: string): string {
  const format = new Intl.NumberFormat(locale, { style: "currency", currency: "TRY", currencyDisplay: "narrowSymbol" })
  // A string, not a number: Intl then writes the exact digits.
  return format.format(value as `${number}`)
}

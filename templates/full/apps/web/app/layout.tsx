import type { ReactNode } from "react"

/**
 * A pass-through. The real layout (<html>, the language, the fonts, the providers) lives in [locale]/layout.tsx,
 * so a change of language remounts it: a layout ABOVE the [locale] folder is kept on the client and would
 * keep the old language and direction.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return children
}

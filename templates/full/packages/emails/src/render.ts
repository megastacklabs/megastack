import { createElement } from "react"
import { render } from "react-email"
import { LinkEmail, type LinkEmailProps } from "./link-email"
// @feature social
import { CodeEmail, type CodeEmailProps } from "./code-email"
// @end

export type LinkEmailInput = Omit<LinkEmailProps, "brand"> & { subject: string; brand?: string }

/** One email that carries a button: "verify your address", "reset your password". Returns HTML + the text twin. */
export async function renderLinkEmail(input: LinkEmailInput) {
  const { subject, brand = "Megastack", ...props } = input
  const html = await render(createElement(LinkEmail, { brand, ...props }))
  const text = `${props.heading}\n\n${props.body}\n\n${props.button}: ${props.url}\n\n${props.ignore}`
  return { subject, html, text }
}

// @feature social
export type CodeEmailInput = Omit<CodeEmailProps, "brand"> & { subject: string; brand?: string }

/** One email that carries a 6-digit code. Returns HTML + the text twin. */
export async function renderCodeEmail(input: CodeEmailInput) {
  const { subject, brand = "Megastack", ...props } = input
  const html = await render(createElement(CodeEmail, { brand, ...props }))
  const text = `${props.heading}\n\n${props.body}\n\n${props.code}\n\n${props.expires}\n${props.ignore}`
  return { subject, html, text }
}
// @end

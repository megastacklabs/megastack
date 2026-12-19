"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { Controller, useFormState, useWatch, type UseFormReturn } from "react-hook-form"
import { asciiDigits, caretIn, expiryTyped, formatCardNumber } from "@workspace/contracts"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { CardFace } from "@/components/payment/card-face"
import { useCardInfo } from "@/components/payment/use-card-info"
import type { ShopForm } from "@/components/payment/shop-schema"
import { useFieldError } from "@/lib/use-field-error"

/** The number in the card's groups. Typing in the middle keeps the caret where it was. */
function grouped(input: HTMLInputElement) {
  const caret = input.selectionStart ?? input.value.length
  const next = formatCardNumber(input.value)
  if (caret < input.value.length) {
    const position = caretIn(next, asciiDigits(input.value.slice(0, caret)).replace(/\D/g, "").length)
    requestAnimationFrame(() => input.setSelectionRange(position, position))
  }
  return next
}

const FIELDS = [
  ["holder", "cardHolder", { autoComplete: "cc-name" }],
  ["number", "cardNumber", { autoComplete: "cc-number", inputMode: "numeric", dir: "ltr" }],
  ["expiry", "cardExpiry", { autoComplete: "cc-exp", inputMode: "numeric", dir: "ltr", placeholder: "MM/YY" }],
  ["cvc", "cardCvc", { autoComplete: "cc-csc", inputMode: "numeric", dir: "ltr", maxLength: 4 }],
] as const

/**
 * The card part of the shop form: the live card picture and the four fields. The fields have NO `name`: a form sent
 * before the page is ready must not carry the card to the web server (the card goes to the API, from the script).
 */
export function CardFields({ form }: { form: UseFormReturn<ShopForm> }) {
  const t = useTranslations("shop")
  const fieldError = useFieldError()
  const card = useWatch({ control: form.control, name: "card" })
  const errors = useFormState({ control: form.control, name: "card" }).errors.card
  const [onBack, setOnBack] = useState(false)
  const digits = asciiDigits(card.number).replace(/\D/g, "")
  const info = useCardInfo(digits.length >= 8 ? digits.slice(0, 8) : null)

  return (
    <FieldSet>
      <FieldLegend>{t("payment")}</FieldLegend>
      <FieldDescription>{t("secure")}</FieldDescription>
      <CardFace number={card.number} holder={card.holder} expiry={card.expiry} cvcLength={card.cvc.length} flipped={onBack} info={info} />
      {/* the picture is hidden from screen readers: what it learned is said here */}
      <p aria-live="polite" className="sr-only">
        {info && [info.bank, info.family, info.type && t(`cardType.${info.type}`)].filter(Boolean).join(", ")}
      </p>
      <FieldGroup className="grid grid-cols-2 gap-4">
        {FIELDS.map(([part, label, input]) => (
          <Controller
            key={part}
            control={form.control}
            name={`card.${part}`}
            render={({ field: { name: _, onChange, onBlur, ...field } }) => (
              <Field data-invalid={!!errors?.[part]} className={part === "holder" || part === "number" ? "col-span-2" : undefined}>
                <FieldLabel htmlFor={`card-${part}`}>{t(label)}</FieldLabel>
                <Input
                  id={`card-${part}`}
                  aria-invalid={!!errors?.[part]}
                  {...input}
                  {...field}
                  onChange={(event) => onChange(part === "number" ? grouped(event.target) : part === "expiry" ? expiryTyped(event.target.value) : event.target.value)}
                  onFocus={part === "cvc" ? () => setOnBack(true) : undefined}
                  onBlur={() => {
                    if (part === "cvc") setOnBack(false)
                    onBlur()
                  }}
                />
                <FieldError errors={[fieldError(errors?.[part])]} />
              </Field>
            )}
          />
        ))}
      </FieldGroup>
    </FieldSet>
  )
}

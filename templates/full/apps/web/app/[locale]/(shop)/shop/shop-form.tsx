"use client"

import { useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { DECLINE_REASONS, DEMO_ITEMS, formatPrice, itemName, lineTotals, type ErrorCode } from "@workspace/contracts"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { Textarea } from "@workspace/ui/components/textarea"
import { CardFields } from "@/components/payment/card-fields"
import { shopForm, type ShopForm as Values } from "@/components/payment/shop-schema"
import { apiPost } from "@/lib/api-client"
import { ltr } from "@/lib/ltr"
import { useFieldError } from "@/lib/use-field-error"

/**
 * The whole shop in one form: what to buy, who it is for, and the card. Pressing Pay makes the order (the API prices it,
 * never this page), then sends the card to the API, which answers with the bank's own page (3D Secure). The bank then
 * sends the person back to their order.
 */
export function ShopForm() {
  const t = useTranslations("shop")
  const errors = useTranslations("errors")
  const locale = useLocale()
  const fieldError = useFieldError()
  const [problem, setProblem] = useState<ErrorCode | null>(null)
  const form = useForm<Values>({
    resolver: zodResolver(shopForm),
    defaultValues: {
      // made when the form is first shown: a second press of "pay" is the same order
      checkoutKey: crypto.randomUUID(),
      qty: DEMO_ITEMS.map(() => 0),
      buyer: { firstName: "", lastName: "", phone: "", city: "", address: "" },
      card: { holder: "", number: "", expiry: "", cvc: "" },
    },
  })
  const { errors: fields, isSubmitting } = form.formState
  const qty = useWatch({ control: form.control, name: "qty" })
  const basket = DEMO_ITEMS.flatMap((item, i) => (qty[i]! > 0 ? [{ id: item.id, qty: qty[i]! }] : []))
  const totals = lineTotals(basket)

  function refuse(code: ErrorCode) {
    // that order is over: the next press makes a new one
    if (code === "ORDER_CLOSED" || DECLINE_REASONS.includes(code)) form.setValue("checkoutKey", crypto.randomUUID())
    setProblem(code)
  }

  async function onSubmit({ checkoutKey, buyer, card }: Values) {
    setProblem(null)
    const placed = await apiPost<{ number: number }>("/api/v1/orders", { checkoutKey, items: basket, buyer, locale })
    if (!placed.ok || !placed.data?.number) return refuse(placed.data?.code ?? "PAYMENT_UNAVAILABLE")
    const paid = await apiPost<{ html?: string }>(`/api/v1/orders/${placed.data.number}/pay`, { card })
    if (paid.ok && paid.data?.html) {
      // the bank's 3D Secure page takes over this one; stay "busy" until it does
      document.open()
      document.write(paid.data.html)
      document.close()
      return new Promise<void>(() => {})
    }
    refuse(paid.data?.code ?? "PAYMENT_UNAVAILABLE")
  }

  return (
    // method="post" and no field has a name: a form sent before the page is ready must never put the card in the address
    <form onSubmit={form.handleSubmit(onSubmit)} method="post" noValidate className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex flex-col gap-8">
        {problem && (
          <Alert variant="destructive">
            <AlertDescription>{errors(problem)}</AlertDescription>
          </Alert>
        )}

        <FieldSet>
          <FieldLegend>{t("items")}</FieldLegend>
          <FieldGroup>
            {DEMO_ITEMS.map((item, i) => {
              const name = itemName(item.id, locale)
              return (
                <Field key={item.id} orientation="horizontal" data-invalid={!!fields.qty}>
                  <div className="flex flex-1 flex-col gap-0.5">
                    <FieldLabel htmlFor={`qty-${item.id}`}>{name}</FieldLabel>
                    <FieldDescription>{t("price", { price: ltr(formatPrice(item.price, locale)) })}</FieldDescription>
                  </div>
                  <Input
                    id={`qty-${item.id}`}
                    type="number"
                    min={0}
                    max={10}
                    inputMode="numeric"
                    dir="ltr"
                    className="w-20"
                    aria-label={t("quantity", { name })}
                    {...form.register(`qty.${i}`, { setValueAs: (value) => (value === "" ? 0 : Number(value)) })}
                  />
                </Field>
              )
            })}
            <FieldError errors={[fieldError(fields.qty?.root ?? fields.qty)]} />
          </FieldGroup>
        </FieldSet>

        <FieldSet>
          <FieldLegend>{t("details")}</FieldLegend>
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!fields.buyer?.firstName}>
                <FieldLabel htmlFor="firstName">{t("firstName")}</FieldLabel>
                <Input id="firstName" autoComplete="given-name" aria-invalid={!!fields.buyer?.firstName} {...form.register("buyer.firstName")} />
                <FieldError errors={[fieldError(fields.buyer?.firstName)]} />
              </Field>
              <Field data-invalid={!!fields.buyer?.lastName}>
                <FieldLabel htmlFor="lastName">{t("lastName")}</FieldLabel>
                <Input id="lastName" autoComplete="family-name" aria-invalid={!!fields.buyer?.lastName} {...form.register("buyer.lastName")} />
                <FieldError errors={[fieldError(fields.buyer?.lastName)]} />
              </Field>
            </div>
            <Field data-invalid={!!fields.buyer?.phone}>
              <FieldLabel htmlFor="phone">{t("phone")}</FieldLabel>
              <Input id="phone" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" placeholder="05XX XXX XX XX" aria-invalid={!!fields.buyer?.phone} {...form.register("buyer.phone")} />
              <FieldDescription>{t("phoneHint")}</FieldDescription>
              <FieldError errors={[fieldError(fields.buyer?.phone)]} />
            </Field>
            <Field data-invalid={!!fields.buyer?.city}>
              <FieldLabel htmlFor="city">{t("city")}</FieldLabel>
              <Input id="city" autoComplete="address-level1" aria-invalid={!!fields.buyer?.city} {...form.register("buyer.city")} />
              <FieldError errors={[fieldError(fields.buyer?.city)]} />
            </Field>
            <Field data-invalid={!!fields.buyer?.address}>
              <FieldLabel htmlFor="address">{t("address")}</FieldLabel>
              <Textarea id="address" autoComplete="street-address" rows={3} aria-invalid={!!fields.buyer?.address} {...form.register("buyer.address")} />
              <FieldDescription>{t("addressHint")}</FieldDescription>
              <FieldError errors={[fieldError(fields.buyer?.address)]} />
            </Field>
          </FieldGroup>
        </FieldSet>

        <CardFields form={form} />
      </div>

      <aside className="bg-muted/40 flex flex-col gap-4 rounded-lg border p-5 lg:sticky lg:top-4" aria-label={t("summary")}>
        <h2 className="text-lg font-semibold">{t("summary")}</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {totals.lines.map((line) => (
            <li key={line.id} className="flex justify-between gap-3">
              <span>
                {itemName(line.id, locale)} <span className="text-muted-foreground">× {line.qty}</span>
              </span>
              <bdi dir="ltr">{formatPrice(line.lineTotal, locale)}</bdi>
            </li>
          ))}
        </ul>
        <div className="flex justify-between border-t pt-4 text-base font-semibold">
          <span>{t("total")}</span>
          <bdi dir="ltr">{formatPrice(totals.total, locale)}</bdi>
        </div>
        <Button type="submit" size="lg" disabled={isSubmitting}>
          {isSubmitting ? t("placing") : t("pay", { amount: ltr(formatPrice(totals.total, locale)) })}
        </Button>
      </aside>
    </form>
  )
}

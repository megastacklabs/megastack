"use client"

import { useEffect, useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import type { ProductHit, ProductSearchResult } from "@workspace/db/queries/products"
import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
  AutocompleteStatus,
} from "@workspace/ui/components/reui/autocomplete"
import { Button } from "@workspace/ui/components/button"
import { useRouter } from "@/i18n/navigation"

const DEBOUNCE_MS = 250
const MIN_CHARS = 2

type Answer = { term: string; result: ProductSearchResult | null }

/**
 * The search box. While typing it suggests products (after a short pause, and a newer keystroke cancels the older
 * request). Enter or a suggestion puts the search in the address, and the page lists the results.
 */
export function ProductSearch({ q }: { q: string }) {
  const t = useTranslations("products")
  const locale = useLocale()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [value, setValue] = useState(q)
  const [open, setOpen] = useState(false)
  // The address changed (Back, or the menu): the box follows it. It is not rebuilt, so it keeps the cursor.
  const [listed, setListed] = useState(q)
  if (listed !== q) {
    setListed(q)
    if (value.trim() !== q) setValue(q)
  }
  // the answer remembers what was asked, so an answer for older text is never shown as the answer for newer text
  const [answer, setAnswer] = useState<Answer | null>(null)
  const term = value.trim()
  const asking = term.length >= MIN_CHARS
  const current = asking && answer?.term === term ? answer : null
  const items = asking ? (answer?.result?.items ?? []) : []

  useEffect(() => {
    if (term.length < MIN_CHARS) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/products/search?${new URLSearchParams({ q: term, locale })}`, {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error(String(res.status))
        setAnswer({ term, result: (await res.json()) as ProductSearchResult })
      } catch {
        if (!controller.signal.aborted) setAnswer({ term, result: null })
      }
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [term, locale])

  const show = (search: string) =>
    startTransition(() => router.push(search ? `/dashboard/products?${new URLSearchParams({ q: search })}` : "/dashboard/products"))

  const status = !asking
    ? null
    : !current
      ? t("searching")
      : !current.result
        ? t("failed")
        : current.result.items.length === 0
          ? t("noMatches")
          : current.result.close
            ? t("closeSuggestions")
            : null

  return (
    <form
      role="search"
      aria-busy={pending}
      className="flex w-full gap-2 sm:max-w-md"
      onSubmit={(event) => {
        event.preventDefault()
        setOpen(false)
        show(term)
      }}
    >
      <div className="min-w-0 flex-1">
        <Autocomplete
          open={open}
          onOpenChange={setOpen}
          items={items}
          // the database already chose and ordered them
          filter={null}
          value={value}
          itemToStringValue={(item: ProductHit) => item.name}
          onValueChange={(next, details) => {
            setValue(next)
            // a suggestion was chosen, or the box was emptied: list that now
            if (details.reason === "item-press" || (!next && q)) show(next.trim())
          }}
        >
          <AutocompleteInput
            name="q"
            size="lg"
            showClear
            // typed text finds its own direction; an empty box follows the page, so the hint starts on its side
            dir={value ? "auto" : undefined}
            maxLength={100}
            autoComplete="off"
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchLabel")}
            clearLabel={t("clear")}
          />
          {asking && (
            <AutocompleteContent>
              <AutocompleteStatus>{status}</AutocompleteStatus>
              <AutocompleteList>
                {(item: ProductHit) => (
                  <AutocompleteItem key={item.id} value={item} className="flex-col items-start">
                    <span className="font-medium">{item.name}</span>
                    <span className="text-muted-foreground text-xs" dir="ltr">
                      {item.code}
                    </span>
                  </AutocompleteItem>
                )}
              </AutocompleteList>
            </AutocompleteContent>
          )}
        </Autocomplete>
      </div>
      {/* Needed for Enter too: base-ui adds a hidden second field, and a form with two ignores Enter without a button */}
      <Button type="submit">{t("submit")}</Button>
    </form>
  )
}

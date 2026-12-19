"use client"

import { useTranslations } from "next-intl"
import { CARD_COLOURS, CARD_NEUTRAL, cardPicture, SCHEMES, type CardInfo } from "@workspace/contracts"
import { cn } from "@workspace/ui/lib/utils"

const FACE =
  "absolute inset-0 flex flex-col justify-between overflow-hidden rounded-2xl bg-linear-to-br from-white/20 via-transparent to-black/30 p-5 text-white shadow-lg backface-hidden transition-colors duration-300 motion-reduce:transition-none"

/**
 * The card picture above the fields: it fills as the person types and turns over for the security code. It is
 * decoration (hidden from screen readers, the fields are what counts) and reads left to right, like a real card.
 * Not shadcn's: its registries have no card picture that turns by itself when a field is focused (checked: @shadcn,
 * @kibo-ui's credit-card flips on hover only and has no colour per bank).
 */
export function CardFace({
  number,
  holder,
  expiry,
  cvcLength,
  flipped,
  info,
}: {
  number: string
  holder: string
  expiry: string
  /** The code itself is never drawn, only a dot per digit. */
  cvcLength: number
  flipped: boolean
  info: CardInfo | null
}) {
  const t = useTranslations("shop")
  const shown = cardPicture(number, expiry)
  const colour = (info?.family && CARD_COLOURS[info.family]) || CARD_NEUTRAL
  const scheme = info?.scheme ? SCHEMES[info.scheme] : ""

  return (
    <div aria-hidden dir="ltr" className="mx-auto w-full max-w-sm perspective-distant select-none">
      <div className={cn("relative aspect-[1.586] transform-3d transition-transform duration-400 ease-[cubic-bezier(0.77,0,0.175,1)] motion-reduce:transition-none", flipped && "rotate-y-180")}>
        <div className={FACE} style={{ backgroundColor: colour }}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col">
              <span className="text-lg font-semibold">{info?.family}</span>
              <span className="text-xs opacity-80">{info?.type && t(`cardType.${info.type}`)}</span>
            </div>
            <span className="text-end text-sm font-medium">{info?.bank}</span>
          </div>
          <span className="h-7 w-10 rounded-md bg-linear-to-br from-amber-200 to-amber-500" />
          <span className="font-mono text-lg tracking-wider whitespace-nowrap sm:text-xl">
            {/* keyed by place AND sign: only what just changed fades in */}
            {[...shown.number].map((sign, i) => (
              <span key={`${i}${sign}`} className="inline-block animate-in whitespace-pre fade-in slide-in-from-bottom-1 motion-reduce:animate-none">
                {sign}
              </span>
            ))}
          </span>
          <div className="flex items-end justify-between gap-3">
            {/* left on purpose: the card reads left to right even when the name is Arabic */}
            <bdi className="min-w-0 flex-1 truncate text-left text-sm uppercase">{holder.trim() || <span className="opacity-60">{t("cardHolder")}</span>}</bdi>
            <span className="font-mono text-sm">{shown.until}</span>
            <span className="text-sm font-semibold italic">{scheme}</span>
          </div>
        </div>
        <div className={cn(FACE, "rotate-y-180 px-0")} style={{ backgroundColor: colour }}>
          <span className="h-10 bg-black/70" />
          <div className="mx-5 flex h-9 items-center justify-end rounded-sm bg-white/90 px-3 font-mono tracking-widest text-zinc-900">{"•".repeat(Math.min(cvcLength, 4)) || "CVC"}</div>
          <span className="px-5 text-end text-sm font-semibold italic">{scheme}</span>
        </div>
      </div>
    </div>
  )
}

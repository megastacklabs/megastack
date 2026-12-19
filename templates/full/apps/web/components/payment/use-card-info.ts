"use client"

import { useEffect, useState } from "react"
import type { CardInfo } from "@workspace/contracts"
import { apiPost } from "@/lib/api-client"

/**
 * What a card's first 8 digits (`bin`) tell, or null: not enough digits yet, or nothing known. Paying never needs it, so
 * every failure is simply null. Only those first digits are sent, never the whole number.
 */
export function useCardInfo(bin: string | null): CardInfo | null {
  const [found, setFound] = useState<{ bin: string; info: CardInfo } | null>(null)
  useEffect(() => {
    if (!bin) return
    let current = true
    void apiPost<CardInfo>("/api/v1/cards/info", { bin }).then(({ ok, data }) => {
      if (current && ok && data) setFound({ bin, info: data })
    })
    return () => {
      current = false
    }
  }, [bin])
  return found && found.bin === bin ? found.info : null
}

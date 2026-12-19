"use client"

import { useEffect } from "react"
import type { PaymentState } from "@workspace/contracts"
import { useRouter } from "@/i18n/navigation"

const EVERY_MS = 4000
const GIVE_UP_AFTER = 60

/**
 * An order still waiting for the bank asks the API every few seconds what became of the payment, and when the answer
 * is no longer "waiting" the page is read again. The API is asked, not told: nothing here changes an order.
 */
export function PaymentWatch({ number }: { number: number }) {
  const router = useRouter()
  useEffect(() => {
    let tries = 0
    let timer: ReturnType<typeof setTimeout>
    async function ask() {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/v1/orders/${number}/payment`, { credentials: "include" }).catch(() => null)
      const answer = response?.ok ? ((await response.json().catch(() => null)) as PaymentState | null) : null
      if (answer && answer.state !== "waiting") return router.refresh()
      if (++tries < GIVE_UP_AFTER) timer = setTimeout(ask, EVERY_MS)
    }
    timer = setTimeout(ask, EVERY_MS)
    return () => clearTimeout(timer)
  }, [number, router])
  return null
}

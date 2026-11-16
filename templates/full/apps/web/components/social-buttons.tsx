"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { Button } from "@workspace/ui/components/button"
import { authClient } from "@/lib/auth-client"

/** A provider's name is the same in every language. */
const LABEL: Record<string, string> = { google: "Google" }

/**
 * "Continue with Google". The browser asks the API for Google's address and goes there; Google sends the person
 * back to the API, which sets the session cookie and then returns here, to `next`.
 */
export function SocialButtons({ providers, next }: { providers: string[]; next: string }) {
  const t = useTranslations("auth.social")
  const [busy, setBusy] = useState<string | null>(null)
  if (providers.length === 0) return null

  async function go(provider: string) {
    setBusy(provider)
    const { error } = await authClient.signIn.social({
      provider: provider as "google",
      callbackURL: `${window.location.origin}${next}`,
    })
    // On success the browser has already left for the provider; we only get here when the API refused.
    if (error) setBusy(null)
  }

  return (
    <div className="flex flex-col gap-2">
      {providers.map((provider) => (
        <Button key={provider} type="button" variant="outline" disabled={busy !== null} onClick={() => go(provider)}>
          {busy === provider ? t("opening") : t("continue", { provider: LABEL[provider] ?? provider })}
        </Button>
      ))}
      <div className="text-muted-foreground flex items-center gap-3 text-xs">
        <span className="bg-border h-px flex-1" />
        {t("or")}
        <span className="bg-border h-px flex-1" />
      </div>
    </div>
  )
}

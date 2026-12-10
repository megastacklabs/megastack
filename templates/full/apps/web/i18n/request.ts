import { hasLocale } from "next-intl"
import { getRequestConfig } from "next-intl/server"
import { loadMessages, timeZone } from "@workspace/i18n"
import { routing } from "./routing"

/**
 * Runs for every request on the server: which language, and its messages. `requestLocale` comes from the
 * locale-prefixed address (the proxy sets it); with no prefix, or with a single language, it is undefined and the
 * default language is used.
 */
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale
  return { locale, messages: loadMessages(locale), timeZone }
})

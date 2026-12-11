import { Stack } from "expo-router"
import { headerOptions } from "@/components/ui"
import { useI18n } from "@/lib/i18n"

/** The Products tab's own Stack: its header carries the search bar. */
export default function ProductsStack() {
  const { t, rtl } = useI18n()
  return (
    <Stack screenOptions={headerOptions(rtl)}>
      <Stack.Screen name="products" options={{ title: t("products.title") }} />
    </Stack>
  )
}

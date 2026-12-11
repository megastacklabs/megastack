import { NativeTabs } from "expo-router/native-tabs"
import { fontFamily } from "@/lib/fonts"
import { useI18n } from "@/lib/i18n"

/**
 * The bottom tab bar of a signed-in person. NativeTabs draws the platform's REAL tab bar (UITabBar on iOS, with Liquid
 * Glass on iOS 26+; Material's navigation bar on Android), so it mirrors in Arabic like the rest of the app.
 *
 * Each `Trigger` points at the sibling folder of the same name: `(todos)` is the folder `(todos)/`. A tab is a
 * folder with its own Stack (`(todos)/_layout.tsx`) because native tabs draw no header.
 * Icons: `sf` is an SF Symbols name (iOS), `md` a Material Symbols name (Android). Tabs must not be added or removed
 * while the app runs.
 */
export default function TabsLayout() {
  const { t, rtl } = useI18n()
  return (
    <NativeTabs labelStyle={{ fontFamily: fontFamily(rtl) }}>
      <NativeTabs.Trigger name="(todos)">
        <NativeTabs.Trigger.Icon sf={{ default: "checklist", selected: "checklist.checked" }} md="checklist" />
        <NativeTabs.Trigger.Label>{t("todos.title")}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      {/* @feature search */}
      <NativeTabs.Trigger name="(products)">
        <NativeTabs.Trigger.Icon sf={{ default: "shippingbox", selected: "shippingbox.fill" }} md="inventory_2" />
        <NativeTabs.Trigger.Label>{t("products.title")}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      {/* @end */}
      <NativeTabs.Trigger name="(settings)">
        <NativeTabs.Trigger.Icon sf={{ default: "gearshape", selected: "gearshape.fill" }} md="settings" />
        <NativeTabs.Trigger.Label>{t("mobile.settings")}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  )
}

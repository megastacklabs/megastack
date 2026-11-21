import { Stack } from "expo-router"
import { headerOptions } from "@/components/ui"
import { useI18n } from "@/lib/i18n"

/** The Todos tab's own Stack: it draws the header, and screens pushed from the list would open inside the tab. */
export default function TodosStack() {
  const { t, rtl } = useI18n()
  return (
    <Stack screenOptions={headerOptions(rtl)}>
      <Stack.Screen name="todos" options={{ title: t("todos.title") }} />
    </Stack>
  )
}

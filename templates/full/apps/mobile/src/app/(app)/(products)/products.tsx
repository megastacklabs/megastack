import { useCallback, useEffect, useRef, useState } from "react"
import { BackHandler, FlatList, StyleSheet, View } from "react-native"
import { Stack, useFocusEffect } from "expo-router"
import type { SearchBarCommands } from "react-native-screens"
import { ErrorText, Screen, Txt } from "@/components/ui"
import { useI18n } from "@/lib/i18n"
import { useProducts } from "@/lib/products"

/**
 * The Products tab: the web's product search through the API. The search bar is the platform's own, in the header;
 * the list follows what is typed (the phone's version of the web's suggestions).
 */
export default function Products() {
  const { t, locale } = useI18n()
  const [typed, setTyped] = useState("")
  const [q, setQ] = useState("")
  // wait for a pause in the typing before asking the server
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim().slice(0, 100)), 250)
    return () => clearTimeout(timer)
  }, [typed])

  // Android: the keyboard and the field take the first Back presses; the next one closes the search. Without this it
  // jumps to the first tab and leaves the search open.
  const searchBar = useRef<SearchBarCommands>(null)
  const [open, setOpen] = useState(false)
  useFocusEffect(
    useCallback(() => {
      if (!open) return
      const back = BackHandler.addEventListener("hardwareBackPress", () => {
        searchBar.current?.cancelSearch()
        return true
      })
      return () => back.remove()
    }, [open])
  )

  const products = useProducts(q, locale)
  const pages = products.data?.pages ?? []
  // The notes below name what was typed, so they wait for the answer to THAT search.
  const answer = products.isPlaceholderData ? undefined : pages[0]

  return (
    <Screen>
      <Stack.SearchBar
        ref={searchBar}
        placeholder={t("products.searchPlaceholder")}
        autoCapitalize="none"
        hideWhenScrolling={false}
        onChangeText={(event) => setTyped(event.nativeEvent.text)}
        onCancelButtonPress={() => setTyped("")}
        onOpen={() => setOpen(true)}
        onClose={() => {
          setOpen(false)
          setTyped("")
        }}
      />
      <ErrorText>{products.isError ? t("products.failed") : null}</ErrorText>
      {answer?.close ? <Txt style={styles.muted}>{t("products.close", { q })}</Txt> : null}
      <FlatList
        data={pages.flatMap((page) => page.items)}
        keyExtractor={(product) => product.id}
        keyboardDismissMode="on-drag"
        refreshing={products.isFetching && !products.isFetchingNextPage}
        onRefresh={() => products.refetch()}
        onEndReached={() => {
          if (products.hasNextPage && !products.isFetching) products.fetchNextPage()
        }}
        ListEmptyComponent={
          answer ? <Txt style={styles.empty}>{q ? t("products.nothing", { q }) : t("products.empty")}</Txt> : undefined
        }
        ListFooterComponent={
          answer?.total ? (
            <Txt style={styles.summary}>
              {t("products.summary", {
                total: answer.total,
                page: pages.length,
                last: Math.ceil(answer.total / answer.items.length),
              })}
            </Txt>
          ) : undefined
        }
        renderItem={({ item }) => (
          <View style={styles.item}>
            <Txt bold>{item.name}</Txt>
            {item.description ? <Txt style={styles.muted}>{item.description}</Txt> : null}
            <Txt style={styles.code}>{item.code}</Txt>
          </View>
        )}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  item: { gap: 2, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#e4e4e7" },
  muted: { color: "#71717a", fontSize: 14 },
  code: { color: "#a1a1aa", fontSize: 12 },
  empty: { color: "#71717a", textAlign: "center", marginTop: 32 },
  summary: { color: "#71717a", fontSize: 14, textAlign: "center", paddingVertical: 12 },
})

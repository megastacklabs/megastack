import { FlatList, Pressable, StyleSheet, View } from "react-native"
import { zodResolver } from "@hookform/resolvers/zod"
import { useQueryClient } from "@tanstack/react-query"
import { useForm } from "react-hook-form"
import { todoInput, type TodoInput } from "@workspace/contracts"
import { Button, ErrorText, FormField, LanguageSwitch, LinkButton, Screen, Txt } from "@/components/ui"
import { authClient } from "@/lib/auth-client"
import { useI18n } from "@/lib/i18n"
import { useCreateTodo, useDeleteTodo, useTodos, useUpdateTodo } from "@/lib/todos"

/** The same todos the web dashboard shows: the same API, the same validation schema (`todoInput` from contracts). */
export default function Todos() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const todos = useTodos()
  const create = useCreateTodo()
  const update = useUpdateTodo()
  const remove = useDeleteTodo()
  const { control, handleSubmit, reset } = useForm<TodoInput>({
    resolver: zodResolver(todoInput),
    defaultValues: { title: "" },
  })

  const add = handleSubmit((values) => {
    reset()
    create.mutate(values)
  })

  async function signOut() {
    await authClient.signOut()
    // The next person on this phone must not see this person's list.
    queryClient.clear()
  }

  const failed = todos.isError || create.isError || update.isError || remove.isError

  return (
    <Screen>
      <View style={styles.row}>
        <View style={styles.grow}>
          <FormField control={control} name="title" label={t("todos.new")} onSubmitEditing={() => add()} />
        </View>
        <Button title={t("todos.add")} onPress={() => add()} disabled={create.isPending} />
      </View>
      <ErrorText>{failed ? t("errors.UNKNOWN") : null}</ErrorText>
      <FlatList
        data={todos.data?.rows ?? []}
        keyExtractor={(todo) => todo.id}
        refreshing={todos.isFetching}
        onRefresh={() => todos.refetch()}
        ListEmptyComponent={todos.isPending ? undefined : <Txt style={styles.empty}>{t("todos.emptyAll")}</Txt>}
        renderItem={({ item }) => (
          <View style={styles.item}>
            <Pressable
              style={styles.grow}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.done }}
              accessibilityLabel={t(item.done ? "todos.markNotDone" : "todos.markDone", { title: item.title })}
              onPress={() => update.mutate({ id: item.id, done: !item.done })}
            >
              <Txt style={item.done && styles.done}>{item.title}</Txt>
            </Pressable>
            <LinkButton title={t("todos.deleteAction")} onPress={() => remove.mutate(item.id)} />
          </View>
        )}
      />
      <LanguageSwitch />
      <LinkButton title={t("dashboard.signOut")} onPress={signOut} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  grow: { flex: 1 },
  empty: { color: "#71717a", textAlign: "center", marginTop: 32 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#e4e4e7" },
  done: { textDecorationLine: "line-through", color: "#a1a1aa" },
})

import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { todoListQuery, type Todo } from "@workspace/contracts"
import { listTodos } from "@workspace/db/queries/todos"
import { requireSession } from "@/lib/session"
import { TodosTable } from "./todos-table"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("todos")
  return { title: t("title") }
}

export default async function TodosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const t = await getTranslations("todos")
  const user = await requireSession("/dashboard/todos")

  // The address bar is untrusted input: parse it with the SAME schema the API uses, and fall back to the defaults.
  const raw = Object.fromEntries(
    Object.entries(await searchParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value])
  )
  const parsed = todoListQuery.safeParse(raw)
  const query = parsed.success ? parsed.data : todoListQuery.parse({})

  // Server-side paging, sorting and search: the browser never holds more than one page.
  const { rows, total } = await listTodos(user.id, query)
  const todos: Todo[] = rows.map((row) => ({
    id: row.id,
    title: row.title,
    done: row.done,
    createdAt: row.createdAt.toISOString(),
  }))

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("intro")}</p>
      </div>
      <TodosTable todos={todos} total={total} query={query} />
    </div>
  )
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { Todo, TodoInput, TodoPage, TodoPatch } from "@workspace/contracts"
import { api } from "./api"

/**
 * The todos, through TanStack Query: it keeps the list in memory, tells the screen when it is loading or failed,
 * and reloads the list after every change (`invalidateQueries`). Copy this file for your own resources.
 */
const KEY = ["todos"]

export function useTodos() {
  return useQuery({
    queryKey: KEY,
    // ponytail: the first 100 only. Use `useInfiniteQuery` with the API's `page` parameter when lists grow.
    queryFn: () => api<TodoPage>("/todos?pageSize=100"),
  })
}

/** Every change ends the same way: the list is asked for again, so the screen shows what the server has. */
function useTodoChange<Input>(request: (input: Input) => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: request, onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }) })
}

export const useCreateTodo = () =>
  useTodoChange((input: TodoInput) => api<Todo>("/todos", { method: "POST", body: JSON.stringify(input) }))

export const useUpdateTodo = () =>
  useTodoChange(({ id, ...patch }: TodoPatch & { id: string }) =>
    api<Todo>(`/todos/${id}`, { method: "PATCH", body: JSON.stringify(patch) })
  )

export const useDeleteTodo = () => useTodoChange((id: string) => api<void>(`/todos/${id}`, { method: "DELETE" }))

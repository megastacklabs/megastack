"use client"

import { useEffect, useTransition } from "react"
import { useTranslations } from "next-intl"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { todoInput, type Todo, type TodoInput } from "@workspace/contracts"
import { Button } from "@workspace/ui/components/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@workspace/ui/components/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { useFieldError } from "@/lib/use-field-error"
import { createTodoAction, updateTodoAction } from "./actions"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Set to edit that todo; unset to create a new one. */
  todo?: Todo
}

/** Create and edit share one form: react-hook-form checks it with the shared Zod schema, then a server action saves. */
export function TodoDialog({ open, onOpenChange, todo }: Props) {
  const t = useTranslations("todos")
  const common = useTranslations("common")
  const errorsT = useTranslations("errors")
  const fieldError = useFieldError()
  const [pending, startTransition] = useTransition()
  const form = useForm<TodoInput>({ resolver: zodResolver(todoInput), defaultValues: { title: todo?.title ?? "" } })

  // The dialog is reused: start from the right title each time it opens.
  useEffect(() => {
    if (open) form.reset({ title: todo?.title ?? "" })
  }, [open, todo, form])

  function onSubmit(values: TodoInput) {
    startTransition(async () => {
      const result = todo ? await updateTodoAction(todo.id, values) : await createTodoAction(values)
      if (result.ok) {
        toast.success(todo ? t("saved") : t("added"))
        onOpenChange(false)
        return
      }
      // The server checks again (the browser is not trusted): show its message under the input.
      if (result.fields?.title) form.setError("title", { message: result.fields.title })
      else toast.error(errorsT(result.error ?? "UNKNOWN"))
    })
  }

  const { errors } = form.formState

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{todo ? t("editTitle") : t("newTitle")}</DialogTitle>
          <DialogDescription>{todo ? t("editDescription") : t("newDescription")}</DialogDescription>
        </DialogHeader>
        <form method="post" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.title}>
              <FieldLabel htmlFor="title">{t("titleLabel")}</FieldLabel>
              <Input id="title" autoFocus aria-invalid={!!errors.title} {...form.register("title")} />
              <FieldError errors={[fieldError(errors.title)]} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {common("cancel")}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? common("saving") : common("save")}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}

"use client"

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"
import { Button } from "@workspace/ui/components/button"

type Props = { label: string; active: boolean; dir: "asc" | "desc"; onSort: (dir: "asc" | "desc") => void }

/** The heading of a column that sorts. The table keeps the choice in the address and the database does the sorting. */
export function SortHeader({ label, active, dir, onSort }: Props) {
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown
  return (
    <Button variant="ghost" size="sm" className="-ms-2.5" onClick={() => onSort(active && dir === "asc" ? "desc" : "asc")}>
      {label}
      <Icon className="size-3.5" aria-hidden />
    </Button>
  )
}

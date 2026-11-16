import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { listMedia } from "@workspace/db/queries/media"
import { requireSession } from "@/lib/session"
import { mediaUrl } from "@/lib/storage"
import { FilesView, type FileItem } from "./files-view"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("files")
  return { title: t("title") }
}

/**
 * A picture that has been "processing" this long will never finish: its job was lost (Redis restarted without
 * persistence, the job could not be queued) or the file never arrived. Show it as failed instead of spinning forever.
 * ponytail: derived at read time, no cron. Add a sweep that marks the rows (or re-queues them) when you need the data fixed.
 */
const STALE_AFTER_MS = 15 * 60 * 1000

export default async function FilesPage() {
  const t = await getTranslations("files")
  const user = await requireSession("/dashboard/files")
  // The newest 48. A real app would page this like the todos list.
  const { rows } = await listMedia(user.id, { page: 1, pageSize: 48 })

  const files: FileItem[] = rows.map((row) => {
    const sizes = row.sizes ?? []
    const stale = row.status === "processing" && Date.now() - row.createdAt.getTime() > STALE_AFTER_MS
    return {
      id: row.id,
      name: row.name,
      status: stale ? ("failed" as const) : row.status,
      width: row.width,
      height: row.height,
      // The browser picks the copy that fits: `srcset` lists every width the worker made.
      srcSet: row.status === "ready" ? sizes.map((w) => `${mediaUrl(row.id, w)} ${w}w`).join(", ") : null,
      src: row.status === "ready" && sizes.length > 0 ? mediaUrl(row.id, sizes[Math.min(1, sizes.length - 1)]!) : null,
    }
  })

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("intro")}</p>
      </div>
      <FilesView files={files} />
    </div>
  )
}

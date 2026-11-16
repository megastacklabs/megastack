"use client"

import { useEffect } from "react"
import { useTranslations } from "next-intl"
import { useUploadFiles } from "@better-upload/client"
import { toast } from "sonner"
import { Badge } from "@workspace/ui/components/badge"
import { UploadDropzone } from "@workspace/ui/components/upload-dropzone"
import { useRouter } from "@/i18n/navigation"

export type FileItem = {
  id: string
  name: string
  status: "processing" | "ready" | "failed"
  width: number | null
  height: number | null
  srcSet: string | null
  src: string | null
}

const POLL_MS = 2000

export function FilesView({ files }: { files: FileItem[] }) {
  const t = useTranslations("files")
  const router = useRouter()

  const control = useUploadFiles({
    route: "images",
    // Settles whether or not every file made it: show what worked, then reload the list.
    onUploadSettle: ({ files: done, failedFiles }) => {
      if (done.length > 0) toast.success(t("uploaded", { count: done.length }))
      if (failedFiles.length > 0) toast.error(t("uploadFailed"))
      router.refresh()
    },
    onError: () => toast.error(t("uploadFailed")),
  })

  // The worker makes the copies in the background: while any picture is still being processed, look again.
  const waiting = files.some((file) => file.status === "processing")
  useEffect(() => {
    if (!waiting) return
    const id = setInterval(() => router.refresh(), POLL_MS)
    return () => clearInterval(id)
  }, [waiting, router])

  return (
    <div className="flex flex-col gap-6">
      <UploadDropzone control={control} accept="image/*" label={t("dropLabel")} description={t("dropDescription")} dropLabel={t("dropActive")} />

      {files.length === 0 ? (
        <p className="text-muted-foreground py-8 text-center text-sm">{t("empty")}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {files.map((file) => (
            <li key={file.id} className="flex flex-col gap-2 rounded-lg border p-2">
              {file.src ? (
                // A plain <img> with srcset: the worker already made the right sizes, so no image optimizer is needed.
                // No fixed shape: the picture keeps its own (block, full width, height from its ratio).
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={file.src}
                  srcSet={file.srcSet ?? undefined}
                  sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
                  width={file.width ?? undefined}
                  height={file.height ?? undefined}
                  alt={file.name}
                  className="block h-auto w-full rounded-md"
                />
              ) : (
                <div className="bg-muted text-muted-foreground flex min-h-24 items-center justify-center rounded-md text-xs">
                  {t(`statuses.${file.status}`)}
                </div>
              )}
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate" title={file.name} dir="auto">
                  {file.name}
                </span>
                <Badge variant={file.status === "failed" ? "destructive" : "outline"}>{t(`statuses.${file.status}`)}</Badge>
              </div>
              {file.width && file.height && (
                <span className="text-muted-foreground text-xs tabular-nums" dir="ltr">
                  {t("size", { width: file.width, height: file.height })}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

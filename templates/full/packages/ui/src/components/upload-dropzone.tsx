"use client"

import { useId } from "react"
import type { UploadHookControl } from "@better-upload/client"
import { Loader2, Upload } from "lucide-react"
import { useDropzone } from "react-dropzone"
import { cn } from "@workspace/ui/lib/utils"

type UploadDropzoneProps = {
  /** What `useUploadFiles({ route })` from @better-upload/client returns. */
  control: UploadHookControl<true>
  /** The headline, e.g. "Drag pictures here or click to choose". Every visible word is a prop: no language is built in. */
  label: string
  /** The small print under it: accepted types, size limit. */
  description?: string
  /** Shown while a file is dragged over the box. */
  dropLabel: string
  /** `accept` of the file input, e.g. "image/*". */
  accept?: string
}

/** A drag-and-drop box. The browser sends each file straight to object storage with a signed address. */
export function UploadDropzone({ control: { upload, isPending }, label, description, dropLabel, accept }: UploadDropzoneProps) {
  const id = useId()

  const { getRootProps, getInputProps, isDragActive, inputRef } = useDropzone({
    onDrop: (files) => {
      if (files.length > 0 && !isPending) upload(files)
      // let the same file be picked again
      if (inputRef.current) inputRef.current.value = ""
    },
    noClick: true,
  })

  return (
    <div className={cn("border-input relative rounded-lg border border-dashed transition-colors", isDragActive && "border-primary/80")}>
      <label
        {...getRootProps()}
        htmlFor={id}
        className={cn(
          "flex w-full cursor-pointer flex-col items-center justify-center rounded-lg px-2 py-8 transition-colors",
          isPending ? "text-muted-foreground cursor-not-allowed" : "hover:bg-accent/50",
          isDragActive && "opacity-0"
        )}
      >
        {isPending ? <Loader2 className="size-6 animate-spin" aria-hidden /> : <Upload className="size-6" aria-hidden />}
        <p className="mt-3 text-sm font-semibold">{label}</p>
        {description && <p className="text-muted-foreground mt-1 max-w-72 text-center text-xs">{description}</p>}
        <input {...getInputProps()} id={id} type="file" multiple accept={accept} disabled={isPending} />
      </label>

      {isDragActive && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center rounded-lg bg-accent">
          <Upload className="size-6" aria-hidden />
          <p className="mt-3 text-sm font-semibold">{dropLabel}</p>
        </div>
      )}
    </div>
  )
}

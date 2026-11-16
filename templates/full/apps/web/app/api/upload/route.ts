// @feature uploads
import { randomUUID } from "node:crypto"
import { RejectUpload, route, type Router } from "@better-upload/server"
import { toRouteHandler } from "@better-upload/server/adapters/next"
import { createMedia } from "@workspace/db/queries/media"
import { enqueueImage } from "@workspace/queue/producer"
import { getSession } from "@/lib/session"
import { BUCKET, storage } from "@/lib/storage"

/**
 * Uploads are signed HERE (Next.js), never in the Hono API, and the bytes never pass through any server of ours:
 * this route hands the browser a signed address and the browser PUTs the file straight to the bucket. A Node
 * process streaming a 10 MB picture would be tied up for the whole transfer and buy nothing.
 *
 * `onBeforeUpload` is the one place that refuses: who may upload, what, how big. Hiding the dropzone from someone
 * is not enforcement; this is.
 */
const MB = 1024 * 1024
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]
const EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
}

const router: Router = {
  client: storage,
  bucketName: BUCKET,
  routes: {
    images: route({
      multipleFiles: true,
      maxFiles: 10,
      fileTypes: IMAGE_TYPES,
      maxFileSize: 10 * MB,

      async onBeforeUpload() {
        const session = await getSession()
        if (!session?.user) throw new RejectUpload("Sign in to upload.")
        return {
          metadata: { userId: session.user.id },
          // The storage key is OURS, never the person's file name: a name can collide with another object, carry
          // `../`, or hide a second extension. A UUID plus an extension from the checked MIME type cannot.
          generateObjectInfo: ({ file }) => ({
            key: `uploads/${session.user.id}/${randomUUID()}.${EXTENSION[file.type] ?? "bin"}`,
          }),
        }
      },

      /**
       * Runs after the address is signed, BEFORE the browser has finished sending. The row is written first (so a
       * person who closes the tab still has a record) and the job is queued; the worker retries until the file is
       * there. A file that never arrives ends as "failed" after the last retry.
       */
      async onAfterSignedUrl({ files, metadata }) {
        const { userId } = metadata as { userId: string }
        for (const file of files) {
          const row = await createMedia(userId, { name: file.name.slice(0, 255), originalKey: file.objectInfo.key })
          // a failure to queue must not fail the upload: the row stays "processing" and can be queued again
          await enqueueImage({ mediaId: row.id }).catch((error) =>
            console.error("[queue] could not queue the image job", error instanceof Error ? error.message : error)
          )
        }
      },
    }),
  },
}

export const { POST } = toRouteHandler(router)
// @end

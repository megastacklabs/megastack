// @feature uploads
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3"
// @feature demo
import { DeleteObjectCommand } from "@aws-sdk/client-s3"
// @end
import sharp from "sharp"
import { getMedia, markMediaReady } from "@workspace/db/queries/media"
import type { ImageJob } from "@workspace/queue"
import { env } from "./env"

const s3 = new S3Client({
  region: env.S3_REGION,
  endpoint: env.S3_INTERNAL_ENDPOINT ?? env.S3_ENDPOINT,
  // MinIO and most self-hosted S3 want the bucket in the path, not in the host name.
  forcePathStyle: true,
  credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
})

// @feature demo
/** Takes stored files away, each by its exact key. One that cannot be removed is logged and the rest go on. */
export async function removeFiles(keys: string[]) {
  for (const key of keys)
    await s3
      .send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }))
      .catch((error: Error) => console.error(`[worker] ${key} was not removed:`, error.message))
}
// @end

const RUNGS = [160, 400, 800, 1600]
const MAX_WIDTH = 1920

/**
 * The widths to make for a picture `width` pixels wide: the standard rungs that are SMALLER than it, plus the
 * picture's own width (never more than MAX_WIDTH). Nothing is ever made bigger than the original, and a small
 * picture does not get a "1600" copy that is really a blown-up 500.
 *   4000 -> 160, 400, 800, 1600, 1920      500 -> 160, 400, 500      100 -> 100
 */
export function ladderFor(width: number): number[] {
  const own = Math.min(width, MAX_WIDTH)
  return [...RUNGS.filter((rung) => rung < own), own]
}

/**
 * Turns one uploaded original into web-sized WebP copies: `images/<id>/w<width>.webp`.
 * THROWS when the original is not in storage yet (the browser may still be sending it) so BullMQ retries with
 * backoff; the worker marks the row "failed" only after the last attempt.
 */
export async function processImage({ mediaId }: ImageJob) {
  const row = await getMedia(mediaId)
  if (!row) return // deleted while it waited: nothing to do

  const original = await s3.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: row.originalKey }))
  const bytes = Buffer.from(await original.Body!.transformToByteArray())

  // The size a person SEES: a camera can store a picture turned on its side (EXIF orientation 5 to 8), and then the
  // stored width is the visible height.
  const meta = await sharp(bytes).metadata()
  const turned = (meta.orientation ?? 1) >= 5
  const width = (turned ? meta.height : meta.width) ?? 0
  const height = (turned ? meta.width : meta.height) ?? 0
  if (!width || !height) throw new Error("not a readable picture")

  // .rotate() applies that orientation, so a phone photo is not sideways in the copies.
  const image = sharp(bytes).rotate()

  const sizes = ladderFor(width)
  for (const size of sizes) {
    const copy = await image.clone().resize({ width: size, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()
    await s3.send(
      new PutObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: `images/${row.id}/w${size}.webp`,
        Body: copy,
        ContentType: "image/webp",
        // a copy's key never changes its content: browsers and CDNs may keep it for good
        CacheControl: "public, max-age=31536000, immutable",
      })
    )
  }
  await markMediaReady(row.id, { width, height, sizes })
}
// @end

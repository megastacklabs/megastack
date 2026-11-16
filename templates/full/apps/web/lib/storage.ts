// @feature uploads
import { minio } from "@better-upload/server/clients"

/**
 * Object storage (MinIO locally; any S3-compatible service in production).
 *
 * `storage` signs the addresses the BROWSER uploads to, so S3_ENDPOINT must be an address the browser can reach.
 * The bytes never pass through this server: the browser PUTs straight to the bucket.
 */
export const BUCKET = process.env.S3_BUCKET ?? "media"

export const storage = minio({
  // MinIO ignores the region, but the signer requires one.
  region: process.env.S3_REGION ?? "us-east-1",
  endpoint: process.env.S3_ENDPOINT!,
  accessKeyId: process.env.S3_ACCESS_KEY_ID!,
  secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
})

/**
 * The public address of one web-sized copy the worker made: `<MEDIA_BASE_URL>/images/<id>/w<width>.webp`.
 * The bucket allows public reads of these copies; originals live under `uploads/` and are only read by the worker.
 */
export const mediaUrl = (mediaId: string, width: number) => `${process.env.MEDIA_BASE_URL}/images/${mediaId}/w${width}.webp`
// @end

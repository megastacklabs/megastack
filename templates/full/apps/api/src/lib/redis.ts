import { Redis } from "ioredis"
import { env } from "./env"

/** Sessions and rate limits live here, so several API copies can run side by side. */
export const redis = new Redis(env.REDIS_URL)

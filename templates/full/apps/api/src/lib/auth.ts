import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { redisStorage } from "@better-auth/redis-storage"
// @feature roles
import { admin } from "better-auth/plugins"
import { ac, roles, DEFAULT_ROLE, ADMIN_ROLES } from "@workspace/contracts"
// @end
// @feature mobile
import { expo } from "@better-auth/expo"
// @end
// @feature demo
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api"
// @end
import { db, schema } from "@workspace/db"
// @feature social
import { emailOTP } from "better-auth/plugins"
// @end
import { CLIENT_IP_HEADER } from "./client-ip"
import { sharedCookieDomain } from "./cookie-domain"
// @feature demo
import { DEMO_LOCKED_PATHS, demoBlocks } from "./demo"
// @feature roles
import { demoSite } from "./demo"
// @end
// @end
import { env } from "./env"
import { redis } from "./redis"
import { sendAuthLink } from "./mailer"
// @feature social
import { sendAuthCode } from "./mailer"
// @end

const isDev = env.NODE_ENV !== "production"

/** True when an emailed 6-digit code REPLACES the emailed link for confirming an address (never both: two emails confuse). */
let emailCodes = false
// @feature social
emailCodes = true
/** How long an emailed code works. The email says the same number (sendAuthCode). */
const CODE_MINUTES = 10
// @end

// The web app and the API are two hosts in production. Locally both run on localhost, and cookies ignore ports.
const cookieDomain = sharedCookieDomain(env.WEB_URL, env.API_URL)

export const auth = betterAuth({
  appName: "Megastack",
  baseURL: env.API_URL,
  secret: env.BETTER_AUTH_SECRET,
  // @feature social
  // Routes this app never uses, answered 404: sign-in BY code creates password-less accounts, and the
  // code-based reset skips the wait between sends. (Found in a security review of a production shop.)
  disabledPaths: ["/sign-in/email-otp", "/forget-password/email-otp"],
  // @end

  database: drizzleAdapter(db, { provider: "pg", schema }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    revokeSessionsOnPasswordReset: true,
    // NOT awaited: awaiting makes a real address answer slower than an unknown one, which tells anyone which
    // addresses have an account. A failed send is logged.
    sendResetPassword: async ({ user, url }) => {
      void sendAuthLink("reset", user.email, url).catch((error) =>
        console.error("[auth] the reset email could not be sent", error instanceof Error ? error.message : error)
      )
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    // The emailed LINK. With codes on, the emailOTP plugin supplies this callback itself (a code instead of a
    // link), and one of ours would win over it: so it exists only when codes are off.
    ...(emailCodes
      ? {}
      : {
          sendVerificationEmail: async ({ user, url }: { user: { email: string }; url: string }) => {
            void sendAuthLink("verify", user.email, url).catch((error) =>
              console.error("[auth] the verification email could not be sent", error instanceof Error ? error.message : error)
            )
          },
        }),
  },

  // @feature social
  socialProviders: {
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } }
      : {}),
  },
  // @end

  trustedOrigins: [
    env.WEB_URL,
    // @feature mobile
    "megastack://",
    // Expo Go sends the Metro dev-server address instead of the app scheme.
    ...(isDev ? ["exp://"] : []),
    // @end
  ],

  // @feature demo
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // Only the routes that change a person's way in need to know WHO (the session's person, or the one named in the body).
      const body = ctx.body as { email?: unknown; userId?: unknown } | undefined
      const signedIn = async () => (await getSessionFromCtx(ctx as Parameters<typeof getSessionFromCtx>[0]).catch(() => null))?.user.email
      let who: unknown = DEMO_LOCKED_PATHS.has(ctx.path) ? ((await signedIn()) ?? body?.email) : undefined
      // @feature roles
      // ...and an admin route about the person it acts on, and who is asking
      let actor: unknown
      if (demoSite() && ctx.path.startsWith("/admin/") && typeof body?.userId === "string") {
        who = (await ctx.context.internalAdapter.findUserById(body.userId))?.email
        actor = await signedIn()
      }
      // @end
      const blocked = demoBlocks(
        ctx.path,
        who,
        // @feature roles
        actor
        // @end
      )
      if (blocked) throw new APIError("FORBIDDEN", { code: "DEMO_SITE", message: "This is a demo site." })
    }),
  },
  // @end

  session: { storeSessionInDatabase: true },
  advanced: {
    ...(cookieDomain ? { crossSubDomainCookies: { enabled: true, domain: cookieDomain } } : {}),
    // The visitor's real address for the rate limits, worked out by app.ts (lib/client-ip.ts).
    ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
  },

  // Sessions and rate limits live in Redis, so every API copy sees the same ones.
  secondaryStorage: redisStorage({ client: redis, keyPrefix: "megastack:auth:" }),
  rateLimit: {
    // Explicit: Better Auth turns rate limiting OFF outside production.
    enabled: true,
    storage: "secondary-storage",
    customRules: {
      "/sign-up/email": { window: 600, max: 5 },
      "/sign-in/email": { window: 60, max: 10 },
      // @feature social
      "/sign-in/social": { window: 60, max: 20 },
      // Emails sent: capped per address so nobody can flood an inbox. Guessing a code is limited per CODE instead
      // (allowedAttempts: 3, then it is burned): a per-IP cap on checking would lock out a whole office or mobile carrier.
      "/email-otp/send-verification-otp": { window: 600, max: 5 },
      // @end
      // Never limited: the web SERVER asks these for every visitor, all from one address.
      "/get-session": false,
      "/admin/has-permission": false,
    },
  },

  plugins: [
    // @feature social
    // 6-digit codes, stored HASHED in Redis (the default is plain text), 3 tries, then a new code is needed.
    emailOTP({
      otpLength: 6,
      expiresIn: CODE_MINUTES * 60,
      allowedAttempts: 3,
      storeOTP: "hashed",
      // The emailed code REPLACES the emailed link for confirming an address: the plugin supplies
      // `emailVerification.sendVerificationEmail` (sign-up sends through it because `sendOnSignUp` is on).
      overrideDefaultEmailVerification: true,
      async sendVerificationOTP({ email, otp, type }) {
        if (type !== "email-verification") return
        // NOT awaited: awaiting makes a real address answer slower than an unknown one, which tells anyone
        // which addresses have an account. A failure is logged; "send a new code" works at once.
        void sendAuthCode(email, otp, CODE_MINUTES).catch((error) =>
          console.error("[auth] the code email could not be sent", error instanceof Error ? error.message : error)
        )
      },
    }),
    // @end
    // @feature mobile
    expo(),
    // @end
    // @feature roles
    // `user.role`, `banned`... are added by this plugin: run `pnpm auth:generate` after any change here.
    admin({ ac, roles, defaultRole: DEFAULT_ROLE, adminRoles: ADMIN_ROLES }),
    // @end
  ],
})

export type Session = typeof auth.$Infer.Session

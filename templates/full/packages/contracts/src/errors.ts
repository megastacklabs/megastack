/** The machine-readable `code` an API error carries. Clients translate it; they never show the raw code. */
export const ErrorCode = {
  VALIDATION_FAILED: "VALIDATION_FAILED",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  UNKNOWN: "UNKNOWN",
  /** Too many tries in a short time. */
  RATE_LIMITED: "RATE_LIMITED",
  // @feature demo
  /** The email with the demo sign-in could not be sent. */
  MAIL_FAILED: "MAIL_FAILED",
  // @end
  // @feature payment
  /** The order is paid, failed or expired, or not the person's: press Pay again for a new one. */
  ORDER_CLOSED: "ORDER_CLOSED",
  /** iyzico or the bank refused the payment (usually the card). */
  PAYMENT_DECLINED: "PAYMENT_DECLINED",
  /** Why the bank refused the card, where saying it helps the person (`declineReason`). */
  CARD_NO_FUNDS: "CARD_NO_FUNDS",
  CARD_EXPIRED: "CARD_EXPIRED",
  CARD_CVC_WRONG: "CARD_CVC_WRONG",
  CARD_ONLINE_CLOSED: "CARD_ONLINE_CLOSED",
  CARD_ASK_BANK: "CARD_ASK_BANK",
  /** The bank's own page (3D Secure) was not passed: nothing was charged. */
  BANK_CHECK_FAILED: "BANK_CHECK_FAILED",
  /** The payment company did not answer, or no keys are set. */
  PAYMENT_UNAVAILABLE: "PAYMENT_UNAVAILABLE",
  /** The order is not at the step this button moves it from (someone else was quicker). */
  WRONG_STEP: "WRONG_STEP",
  // @end
} as const

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode]

export type ApiError = { code: ErrorCode; fields?: Record<string, string> }

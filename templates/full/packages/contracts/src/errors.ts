/** The machine-readable `code` an API error carries. Clients translate it; they never show the raw code. */
export const ErrorCode = {
  VALIDATION_FAILED: "VALIDATION_FAILED",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  UNKNOWN: "UNKNOWN",
} as const

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode]

export type ApiError = { code: ErrorCode; fields?: Record<string, string> }

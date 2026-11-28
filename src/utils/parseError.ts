import axios from "axios";

const GENERIC_ERROR = "An unexpected error occurred. Please try again.";

/** One message for every auth/OTP failure so accounts cannot be enumerated. */
export const OTP_ERROR_MESSAGE =
  "Invalid or expired verification code. Please request a new one.";

/**
 * Only exact, static backend messages may reach the UI. Dynamic messages are
 * deliberately excluded because they can embed phone numbers, names, OTPs or
 * internal details returned by the API.
 */
const SAFE_MESSAGES: ReadonlySet<string> = new Set([
  "Driver is already checked in to another queue",
  "User is already a member of this organization",
  "Unauthorized action",
  "Network timeout while connecting to server",
  "Cannot refetch a query that has not been started yet.",
  "Invalid phone number format",
  "Phone number or email address is required.",
  "Invalid verification code. Please check the OTP and try again.",
  OTP_ERROR_MESSAGE,
  "Validation error. Please check your input.",
  "Bad request. Please check your input.",
  "You do not have permission to perform this action.",
  "The requested resource was not found.",
  "This record already exists.",
  "Too many requests. Please wait and try again.",
  "Server error. Please try again later.",
]);

const SAFE_MESSAGE_LOOKUP = new Map(
  [...SAFE_MESSAGES].map((message) => [message.toLowerCase(), message]),
);

/** Backend auth failures that must all collapse to OTP_ERROR_MESSAGE. */
const OTP_FAILURE_MESSAGES: ReadonlySet<string> = new Set([
  "user not found",
  "user not found in this role",
  "user not found with this phone number. please register first.",
  "invalid otp. please check the otp and try again.",
  "otp has expired. please log in again to receive a new one.",
  "too many invalid otp attempts. please log in again to receive a new one.",
  "otp and identity (phone/email) are required",
  "phone number does not match",
  "email does not match",
  "account has been deleted",
  "no active role assigned to this account.",
  "this account holds multiple roles. sign in from the application for the role you need.",
  "user registration failed",
]);

interface ApiError {
  response?: { status?: number; data?: unknown };
  status?: number | string;
  code?: string;
}

interface ErrorHandlerOptions {
  silent?: boolean;
}

const MESSAGE_KEYS = [
  "message",
  "msg",
  "detail",
  "description",
  "error",
  "errors",
  "details",
  "validation",
  "data",
] as const;

/** Collect candidate strings from the usual API error shapes, depth-bounded. */
const collectMessageCandidates = (
  value: unknown,
  depth = 0,
  seen = new Set<object>(),
): string[] => {
  if (value == null || depth > 4) return [];
  if (typeof value === "string") return [value];
  if (typeof value !== "object") return [];
  if (seen.has(value)) return [];
  seen.add(value);

  const candidates: string[] = [];
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 20)) {
      candidates.push(...collectMessageCandidates(item, depth + 1, seen));
    }
    return candidates;
  }

  const record = value as Record<string, unknown>;
  for (const key of MESSAGE_KEYS) {
    if (key in record) {
      candidates.push(...collectMessageCandidates(record[key], depth + 1, seen));
    }
  }
  return candidates;
};

const allowMessage = (raw: string): string | null => {
  const key = raw.trim().toLowerCase();
  if (OTP_FAILURE_MESSAGES.has(key)) return OTP_ERROR_MESSAGE;
  return SAFE_MESSAGE_LOOKUP.get(key) ?? null;
};

const resolveServerMsg = (data?: unknown): string | null => {
  for (const candidate of collectMessageCandidates(data)) {
    const safe = allowMessage(candidate);
    if (safe) return safe;
  }
  return null;
};

const getHttpMessage = (
  httpStatus: number | undefined,
  serverMsg: string | null,
  code?: string,
): string => {
  if (serverMsg) return serverMsg;
  switch (httpStatus) {
    case 400:
      return code === "VALIDATION_ERROR"
        ? "Validation error. Please check your input."
        : "Bad request. Please check your input.";
    case 401: return "Session expired. Please log in again.";
    case 403: return "You do not have permission to perform this action.";
    case 404: return "The requested resource was not found.";
    case 409: return "This record already exists.";
    case 429: return "Too many requests. Please wait and try again.";
    case 500:
    case 502:
    case 503: return "Server error. Please try again later.";
    default: return GENERIC_ERROR;
  }
};

/**
 * A redacted log summary. Axios errors embed request config (headers, data,
 * phone numbers and OTPs), so the raw object is never logged — not even in dev.
 */
const getRedactedDiagnostic = (error: unknown) => {
  const kind = error instanceof Error ? error.name : typeof error;
  if (error == null || typeof error !== "object") return { kind };
  const err = error as ApiError;
  const status =
    typeof err.response?.status === "number"
      ? err.response.status
      : typeof err.status === "number"
        ? err.status
        : undefined;
  const code =
    typeof err.code === "string" && /^[A-Za-z0-9_.-]{1,40}$/.test(err.code)
      ? err.code
      : undefined;
  return { kind, status, code };
};

export const parseError = (
  error: unknown,
  options: ErrorHandlerOptions = {},
): string => {
  if (!options.silent) {
    const diagnostic = getRedactedDiagnostic(error);
    if (import.meta.env.DEV) {
      console.warn("[parseError] dev diagnostic:", diagnostic);
    } else {
      console.warn("[parseError] request failed:", diagnostic);
    }
  }

  // Axios error: { response: { status, data } }
  if (axios.isAxiosError(error) || (typeof error === "object" && error !== null && "response" in error)) {
    const err = error as ApiError;
    const { status: httpStatus, data } = err.response ?? {};
    return getHttpMessage(httpStatus, resolveServerMsg(data), (data as { code?: string })?.code);
  }

  // RTK Query error: { status, data }
  if (typeof error === "object" && error !== null && "status" in error) {
    const rtkErr = error as { status?: number | string; data?: unknown };
    const httpStatus = typeof rtkErr.status === "number" ? rtkErr.status : undefined;
    const data = rtkErr.data as { code?: string } | undefined;
    return getHttpMessage(httpStatus, resolveServerMsg(rtkErr.data), data?.code);
  }

  // RTK Query serialized error / Error / plain string: allow-list only.
  if (typeof error === "object" && error !== null && "message" in error && typeof (error as { message?: unknown }).message === "string") {
    return allowMessage((error as { message: string }).message) ?? GENERIC_ERROR;
  }

  if (error instanceof Error) {
    return allowMessage(error.message) ?? GENERIC_ERROR;
  }

  if (typeof error === "string") {
    return allowMessage(error) ?? GENERIC_ERROR;
  }

  return GENERIC_ERROR;
};

export default parseError;

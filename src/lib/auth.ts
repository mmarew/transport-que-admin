const AUTH_STORAGE_KEY = "queueadmin:user";
const LEGACY_AUTH_STORAGE_KEY = "queueadmin:auth";
const LEGACY_TOKEN_KEYS = ["drAx_tk_9f", "token"];
// Cached server records are session-scoped and must not outlive the sign-out on
// a shared browser, even though only the picker label/id is written now.
const SESSION_CACHE_KEYS = ["cachedCompanies"];

export interface StoredUser {
  userId: number;
  userUniqueId: string;
  fullName: string;
  phoneNumber: string;
  email: string;
  roleId: number;
}

export interface StoredAuth {
  userData: StoredUser;
}

// Session identity is kept in memory only. The browser-owned httpOnly cookie is
// the actual credential; AuthContext rehydrates this profile from /user/self
// on every page load. Persisting the profile (name, phone, email, role) in
// localStorage is what INSA reported as CWE-922, so it is deliberately gone.
let currentAuth: StoredAuth | null = null;

const purgeLegacyStorage = (): void => {
  try {
    [
      AUTH_STORAGE_KEY,
      LEGACY_AUTH_STORAGE_KEY,
      ...LEGACY_TOKEN_KEYS,
    ].forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });
  } catch {
    // Storage unavailable — nothing else to do.
  }
};

export function getStoredAuth(): StoredAuth | null {
  // Remove data written by older releases before returning the in-memory user.
  purgeLegacyStorage();
  return currentAuth;
}

export function storeAuth(auth: StoredAuth): void {
  currentAuth = auth;
  purgeLegacyStorage();
}

export function clearAuth(): void {
  currentAuth = null;
  purgeLegacyStorage();
  try {
    for (const key of SESSION_CACHE_KEYS) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
  } catch {
    // Storage unavailable — nothing else to do.
  }
}

/** JWT is delivered via httpOnly cookie; there is no token to read. */
export function getToken(): string | null {
  purgeLegacyStorage();
  return null;
}

// ─── Centralised session-expiry handling ─────────────────────────────────────
import { toast } from "sonner";

export const SESSION_EXPIRY_MESSAGES: readonly string[] = [
  "Token verification failed",
  "User not found in the token",
  "jwt malformed",
  "Token not active",
  "Token expired",
  "Invalid token",
  "Your token has expired",
  "Authorization header missing",
];

export const isSessionExpiry401 = (error: unknown): boolean => {
  const data =
    (error as { response?: { data?: unknown } })?.response?.data ??
    (error as { data?: unknown })?.data;
  const body = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  const candidates = [body?.error, body?.message].filter(
    (v): v is string => typeof v === "string",
  );
  if (candidates.length === 0) return true;
  const text = candidates.join(" ").toLowerCase();
  return SESSION_EXPIRY_MESSAGES.some((m) => text.includes(m.toLowerCase()));
};

const PUBLIC_ENDPOINTS: readonly string[] = [
  "/user/loginUser",
  "/user/verifyUserByOTP",
  "/user/createUser",
  "/user/self",
  "/user/logout",
];

export const isPublicEndpoint = (url?: string): boolean => {
  if (!url) return false;
  const path = url.split("?")[0].split("#")[0].replace(/^https?:\/\/[^/]+/i, "");
  return PUBLIC_ENDPOINTS.includes(path);
};

const SESSION_RESET_COOLDOWN_MS = 2_000;
let lastSessionResetAt = Number.NEGATIVE_INFINITY;

export const triggerSessionLogout = (): void => {
  const now = Date.now();
  if (now < lastSessionResetAt) lastSessionResetAt = Number.NEGATIVE_INFINITY;
  if (now - lastSessionResetAt < SESSION_RESET_COOLDOWN_MS) return;
  lastSessionResetAt = now;
  clearAuth();
  toast.error("Your session has ended. Please sign in again.");
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("auth:logout"));
    if (!window.location.pathname.startsWith("/login")) {
      window.location.href = "/login";
    }
  }
};

export const maybeLogoutOn401 = (error: unknown): void => {
  const status =
    (error as { response?: { status?: number } })?.response?.status ??
    (error as { status?: number })?.status;
  if (status !== 401) return;
  if (!getStoredAuth()) return;
  const config = (error as { config?: { url?: string } })?.config;
  const url = config?.url ?? (error as { url?: string })?.url;
  if (isPublicEndpoint(url)) return;
  if (!isSessionExpiry401(error)) return;
  triggerSessionLogout();
};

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

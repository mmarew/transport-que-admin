import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearAuth,
  getStoredAuth,
  getToken,
  storeAuth,
  type StoredAuth,
} from "../lib/auth";

const AUTH: StoredAuth = {
  userData: {
    userId: 1,
    userUniqueId: "user-123",
    fullName: "Test User",
    phoneNumber: "+251911111111",
    email: "test@example.com",
    roleId: 11,
  },
};

const makeStorage = (): Storage => {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key: string) => values.get(key) ?? null,
    key: (index: number) => Array.from(values.keys())[index] ?? null,
    removeItem: (key: string) => {
      values.delete(key);
    },
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
};

describe("queue auth storage (CWE-922)", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", makeStorage());
    vi.stubGlobal("sessionStorage", makeStorage());
    clearAuth();
  });

  afterEach(() => {
    clearAuth();
    vi.unstubAllGlobals();
  });

  it("keeps the profile in memory without writing browser storage", () => {
    storeAuth(AUTH);

    expect(getStoredAuth()).toEqual(AUTH);
    expect(localStorage.getItem("queueadmin:user")).toBeNull();
    expect(localStorage.getItem("queueadmin:auth")).toBeNull();
    expect(sessionStorage.getItem("queueadmin:user")).toBeNull();
    expect(sessionStorage.getItem("queueadmin:auth")).toBeNull();
  });

  it("purges legacy profile and token keys on read", () => {
    localStorage.setItem("queueadmin:user", JSON.stringify(AUTH.userData));
    localStorage.setItem("queueadmin:auth", JSON.stringify(AUTH));
    localStorage.setItem("drAx_tk_9f", "legacy-jwt");
    sessionStorage.setItem("token", "legacy-jwt");

    expect(getStoredAuth()).toBeNull();
    expect(localStorage.getItem("queueadmin:user")).toBeNull();
    expect(localStorage.getItem("queueadmin:auth")).toBeNull();
    expect(localStorage.getItem("drAx_tk_9f")).toBeNull();
    expect(sessionStorage.getItem("token")).toBeNull();
  });

  it("never exposes a JS-readable token", () => {
    expect(getToken()).toBeNull();
  });

  it("clears the in-memory profile, legacy keys and cached company records on logout", () => {
    storeAuth(AUTH);
    localStorage.setItem("queueadmin:user", JSON.stringify(AUTH.userData));
    localStorage.setItem(
      "cachedCompanies",
      JSON.stringify([{ companyUniqueId: "co-1", companyName: "Example" }]),
    );

    clearAuth();

    expect(getStoredAuth()).toBeNull();
    expect(localStorage.getItem("queueadmin:user")).toBeNull();
    expect(localStorage.getItem("cachedCompanies")).toBeNull();
  });
});

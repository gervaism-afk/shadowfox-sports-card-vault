const preferenceKey = "shadowfox-remember-me";
export function remembersSession() {
  return typeof window !== "undefined" && localStorage.getItem(preferenceKey) !== "false";
}
export function setRememberSession(remember: boolean) {
  localStorage.setItem(preferenceKey, String(remember));
}

// Match the existing Supabase browser key so current sessions remain usable.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const vaultSessionKey = url ? "sb-" + new URL(url).hostname.split(".")[0] + "-auth-token" : undefined;

export function currentSessionRemembered() {
  return !!vaultSessionKey && !sessionStorage.getItem(vaultSessionKey) && !!localStorage.getItem(vaultSessionKey);
}

export function rememberCurrentSession(remember: boolean) {
  if (!vaultSessionKey) throw new Error("Session unavailable");
  const value = sessionStorageAdapter.getItem(vaultSessionKey);
  if (!value) throw new Error("Session unavailable");
  // Write the active session before removing its previous copy.
  const target = remember ? localStorage : sessionStorage;
  const other = remember ? sessionStorage : localStorage;
  target.setItem(vaultSessionKey, value);
  setRememberSession(remember);
  other.removeItem(vaultSessionKey);
}

// Keep unremembered sessions within this tab; retain compatibility with existing logins.
export const sessionStorageAdapter = {
  getItem(key: string) { return sessionStorage.getItem(key) ?? localStorage.getItem(key); },
  setItem(key: string, value: string) {
    const target = remembersSession() ? localStorage : sessionStorage;
    const other = remembersSession() ? sessionStorage : localStorage;
    target.setItem(key, value);
    other.removeItem(key);
  },
  removeItem(key: string) { sessionStorage.removeItem(key); localStorage.removeItem(key); },
};

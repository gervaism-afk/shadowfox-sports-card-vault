import { sessionStorageAdapter, vaultSessionKey } from "./session-storage";
import { createClient } from "@supabase/supabase-js";

export const supabase = typeof window === "undefined" || !isSupabaseConfigured()
  ? null
  : createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL || "",
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
      { auth: { storage: sessionStorageAdapter, storageKey: vaultSessionKey, persistSession: true, autoRefreshToken: true } }
    );

export function isSupabaseConfigured() {
  return !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
}

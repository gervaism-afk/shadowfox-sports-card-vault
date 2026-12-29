"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import BetaWelcome from "./BetaWelcome";
import {usePathname} from "next/navigation";

type AuthContextType = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  loading: true,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const recovery = path === "/reset-password";
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase) {
      setSession(null);
      setLoading(false);
      return;
    }

    // INITIAL_SESSION and subsequent updates arrive through one subscription.
    const sub = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
      setLoading(false);
    });

    return () => sub.data.subscription.unsubscribe();
  }, []);

  const value = useMemo(() => ({
    session,
    user: session?.user ?? null,
    loading,
    signOut: async () => { if (supabase) await supabase.auth.signOut({ scope: "local" }); },
  }), [session, loading]);

  return <AuthContext.Provider key={recovery ? "recovery" : session?.user.id ?? "guest"} value={value}>{children}{session && !recovery && path!=="/login" && <BetaWelcome key={session.user.id}/>}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

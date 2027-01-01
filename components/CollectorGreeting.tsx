"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/lib/supabase";

export default function CollectorGreeting({ className, guestText, savedName }: { className: string; guestText?: string; savedName?: string }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [profile, setProfile] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    if (!userId || !supabase || savedName !== undefined) return;
    const controller = new AbortController();
    supabase.from("profiles").select("username").eq("id", userId)
      .abortSignal(controller.signal).maybeSingle()
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setProfile({ id: userId, name: data?.username ?? "" });
      });
    return () => controller.abort();
  }, [userId, savedName]);

  if (!user) return guestText ? <div className="eyebrow">{guestText}</div> : null;

  const displayName = (savedName ?? (profile?.id === user.id ? profile.name : "")).trim();
  const name = displayName.includes("@") ? "" : displayName.split(/\s+/, 1)[0];
  return (
    <div className={className}>
      <span>Welcome back{name && <>, <bdi>{name}</bdi></>}!</span>
    </div>
  );
}

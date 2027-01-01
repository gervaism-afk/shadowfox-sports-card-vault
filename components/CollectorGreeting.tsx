"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/lib/supabase";

export default function CollectorGreeting({ className, guestText }: { className: string; guestText?: string }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [profile, setProfile] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    if (!userId || !supabase) return;
    const controller = new AbortController();
    supabase.from("profiles").select("username").eq("id", userId)
      .abortSignal(controller.signal).maybeSingle()
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        const name = data?.username?.trim();
        if (name && !name.includes("@")) setProfile({ id: userId, name });
      });
    return () => controller.abort();
  }, [userId]);

  if (!user) return guestText ? <div className="eyebrow">{guestText}</div> : null;

  const name = profile?.id === user.id ? profile.name : "";
  return (
    <div className={className}>
      <span>Welcome back{name && <>, <bdi>{name}</bdi></>}!</span>
    </div>
  );
}

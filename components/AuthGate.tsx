"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (loading || user) return;
    function signIn() {
      setOffline(!navigator.onLine);
      if (navigator.onLine) router.replace(pathname === "/tim-hortons" ? "/login?next=tim-hortons" : pathname === "/admin/beta" ? "/login?next=beta-admin" : "/login");
    }
    signIn();
    window.addEventListener("online", signIn);
    return () => window.removeEventListener("online", signIn);
  }, [loading, user, router, pathname]);

  if (loading) return <section className="panel">Checking sign-in…</section>;
  if (!user && offline) return <section className="panel" role="status">
    <h1>You’re offline</h1>
    <p>Reconnect to sign in. Card Vault will open the sign-in page when you’re back online.</p>
  </section>;
  if (!user) return <section className="panel">Redirecting to login…</section>;
  return <>{children}</>;
}

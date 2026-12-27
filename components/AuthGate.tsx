"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) router.replace(pathname === "/tim-hortons" ? "/login?next=tim-hortons" : pathname === "/admin/beta" ? "/login?next=beta-admin" : "/login");
  }, [loading, user, router, pathname]);

  if (loading) return <section className="panel">Checking sign-in…</section>;
  if (!user) return <section className="panel">Redirecting to login…</section>;
  return <>{children}</>;
}

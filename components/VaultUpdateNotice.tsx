"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { canRefreshVault, differentBuild } from "@/lib/release-update";

const current = process.env.NEXT_PUBLIC_SHADOWFOX_BUILD_ID;
const interval = 180_000;
const attemptedKey = "shadowfox-vault-update-attempt";

export function VaultUpdateNotice() {
  const path = usePathname();
  const [available, setAvailable] = useState<string | null>(null);

  useEffect(() => {
    if (!current) return;
    const controller = new AbortController();
    let pending = false;
    async function check() {
      if (pending || !current || document.visibilityState !== "visible") return;
      pending = true;
      try {
        const response = await fetch("/api/release", { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const { build } = await response.json();
        if (!controller.signal.aborted) setAvailable(differentBuild(current, build) ? build : null);
      } catch {
        // An offline tab or a rollback to a build without this endpoint is harmless.
      } finally {
        pending = false;
      }
    }
    void check();
    const timer = window.setInterval(check, interval);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, [path]);

  useEffect(() => {
    if (!available || path !== "/") return;
    const timer = window.setInterval(() => {
      if (!canRefreshVault(window.location.pathname, document.visibilityState === "visible",
        Boolean(document.querySelector("[data-vault-update-safe]")))) return;
      window.clearInterval(timer);
      try {
        const attempt = current + ":" + available;
        if (sessionStorage.getItem(attemptedKey) === attempt) return;
        sessionStorage.setItem(attemptedKey, attempt);
        window.location.reload();
      } catch {
        // Without session storage we cannot prevent a reload loop. Leave the notice instead.
      }
    }, 750);
    return () => window.clearInterval(timer);
  }, [available, path]);

  if (!available || path === "/shop") return null;
  return (
    <aside className="vaultUpdateNotice" aria-label="App update">
      <span role="status">A Vault update is available. Save your work and return to the Vault home to finish updating.</span>
    </aside>
  );
}

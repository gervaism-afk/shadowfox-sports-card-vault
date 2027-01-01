"use client";

import { useState, type ReactNode } from "react";
import { useAuth } from "@/components/AuthProvider";

export default function VaultAccountLink({ vaultUrl, children }: { vaultUrl: string; children: ReactNode }) {
  const { user, signOut } = useAuth();
  const [status, setStatus] = useState<"idle" | "busy" | "failed">("idle");

  async function handleSignOut() {
    setStatus("busy");
    try {
      await signOut();
    } catch {
      setStatus("failed");
    }
  }

  if (!user) return <a className="btn line" href="/login">Sign In{children}</a>;

  return (
    <div className="shopAccount">
      <a className="btn line" href={vaultUrl}>My Vault{children}</a>
      <button type="button" className="btn signOut" onClick={handleSignOut} disabled={status === "busy"}>
        {status === "busy" ? "Signing…" : "Sign Out"}
      </button>
      {status === "failed" && <span role="alert">Could not sign out. Please try again.</span>}
    </div>
  );
}

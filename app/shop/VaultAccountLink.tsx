"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/components/AuthProvider";

export default function VaultAccountLink({ vaultUrl, children }: { vaultUrl: string; children: ReactNode }) {
  const { user } = useAuth();
  return (
    <a className="btn line" href={user ? vaultUrl : "/login"}>
      {user ? "My Vault" : "Sign In"}
      {children}
    </a>
  );
}

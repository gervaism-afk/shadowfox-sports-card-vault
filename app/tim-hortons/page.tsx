"use client";

import AuthGate from "@/components/AuthGate";
import { useAuth } from "@/components/AuthProvider";
import PageShell from "@/components/PageShell";

import Tracker from "@/components/Tracker";

export default function TimHortonsPage() {
  const { user } = useAuth();
  return (
    <PageShell>
      <AuthGate>
        {user && <Tracker key={user.id} account={user.id} />}
      </AuthGate>
    </PageShell>
  );
}

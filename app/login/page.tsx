"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import LoginPanel from "@/components/LoginPanel";
import PageShell from "@/components/PageShell";

export default function LoginPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [reset,setReset]=useState(false);

  useEffect(() => {
    if(new URLSearchParams(window.location.search).get("reset")==="1"){setReset(true);return;}
    if (!loading && user) {
      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(next === "tim-hortons" ? "/tim-hortons" : next === "beta" ? "/beta" : next === "beta-admin" ? "/admin/beta" : "/vault");
    }
  }, [loading, user, router]);

  return <PageShell title={reset ? "Forgot password" : undefined}>
    {reset ? <section className="vaultLoginCard" style={{margin:"0 auto 32px",maxWidth:470}}><LoginPanel resetOnly/></section> : loading || user ? <section className="panel" role="status">Opening your vault…</section> :
      <section className="vaultLanding loginLanding">
        <div className="vaultLandingCopy">
          <div className="vaultEyebrow">ShadowFox Sports Card Vault</div>
          <h1 className="vaultDisplayTitle">Your collection <span>starts here.</span></h1>
          <p className="vaultWelcomeCopy">Log in to your vault, or create an account to start tracking your cards.</p>
        </div>
        <div className="vaultLoginCard"><LoginPanel /></div>
      </section>}
  </PageShell>;
}

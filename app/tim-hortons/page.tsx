"use client";

import { useEffect, useRef, useState } from "react";
import AuthGate from "@/components/AuthGate";
import { useAuth } from "@/components/AuthProvider";
import PageShell from "@/components/PageShell";
import styles from "./tracker.module.css";

const tracker = "https://shadowfox-tims-tracker.vercel.app";

function Tracker({ account }: { account: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [scope, setScope] = useState("");
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let disposed = false;
    const timer = window.setTimeout(() => setStatus("unavailable"), 20000);
    function receive(event: MessageEvent) {
      if (event.origin !== tracker || !frame.current || event.source !== frame.current.contentWindow) return;
      const data = event.data;
      if (data?.type !== "shadowfox-tracker" || !["ready","unavailable"].includes(data.status)) return;
      window.clearTimeout(timer);
      setStatus(data.status);
    }
    window.addEventListener("message", receive);
    // A storage namespace only. Never send a Supabase token, email or sync key.
    async function start() {
      const bytes = new TextEncoder().encode("shadowfox/tims-vault/v1/" + account);
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      if (!disposed) setScope(Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join(""));
    }
    start().catch(() => { if (!disposed) setStatus("unavailable"); });
    return () => {
      disposed = true;
      window.removeEventListener("message", receive);
      window.clearTimeout(timer);
    };
  }, [account, attempt]);

  return <section className={styles.section} aria-labelledby="tims-heading">
    <div className={styles.heading}>
      <div><span className="eyebrow">Hockey checklists</span><h1 id="tims-heading">Tim Hortons</h1></div>
      <a href={tracker + "/"} target="_blank" rel="noopener noreferrer">Open separately ↗</a>
    </div>
    <details className={styles.help}>
      <summary>Already tracking cards on your phone or PC?</summary>
      <p>This view starts separately from All cards. To use existing counts, open Sync on the original tracker and copy your private sync key. Here, select Sync Now and connect with that key. Check the collection ID before confirming. Photos and sales stay in the browser where you added them.</p>
    </details>
    {status === "loading" && <p role="status">Opening your tracker…</p>}
    {status === "unavailable" ? <div className="panel" role="alert">
      <p>The tracker could not open here. Your browser may block embedded storage. Open it separately or retry.</p>
      <button onClick={() => { setScope(""); setStatus("loading"); setAttempt(n => n + 1); }}>Try again</button>
    </div> : scope && <iframe ref={frame} title="Tim Hortons hockey card tracker"
      className={styles.tracker} src={tracker + "/?vault=" + scope}
      referrerPolicy="no-referrer" allow="clipboard-write"
      sandbox="allow-forms allow-scripts allow-same-origin allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox"
      hidden={status !== "ready"} />}
  </section>;
}

export default function TimHortonsPage() {
  const { user } = useAuth();
  return <PageShell><AuthGate>{user && <Tracker key={user.id} account={user.id} />}</AuthGate></PageShell>;
}

"use client";
import { useEffect, useRef, useState } from "react";
import {useBetaVisit} from "@/lib/beta-visit";
import { bindInventory } from "@/lib/tims-inventory";
import type { SyncState } from "@/lib/vault-sync";
import styles from "@/app/tim-hortons/tracker.module.css";

const tracker = "https://shadowfox-tims-tracker.vercel.app";
export const trackerStartupMs = 45000;

export default function Tracker({ account, report }: { account: string; report?:(state:SyncState|"unreported")=>void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [scope, setScope] = useState("");
  const [status, setStatus] = useState<"loading" | "slow" | "ready" | "unavailable" | "timeout">("loading");
  useBetaVisit(status==="ready"?account:undefined,true);
  const [attempt, setAttempt] = useState(0);
  const retried = useRef(false);
  function restart(automatic:boolean) {
    retried.current=automatic;
    setStatus("loading");
    setScope("");
    setAttempt(n=>n+1);
  }
  useEffect(() => {
    let disposed = false;
    let port: MessagePort | undefined;
    let timer:number, slow:number;
    function clearTimers(){
      window.clearTimeout(timer);
      window.clearTimeout(slow);
      window.removeEventListener("online",resume);
    }
    function resume(){
      if(!disposed&&!port)restart(false);
    }
    function failed(reason:"timeout"|"unavailable"){
      clearTimers();
      if(!navigator.onLine){
        window.addEventListener("online",resume,{once:true});
        setStatus("timeout");
      }else if(!retried.current){
        restart(true);
      }else{
        // A late ready message can still complete the second attempt.
        setStatus(reason);
      }
    }
    function receive(event: MessageEvent) {
      if (event.origin !== tracker || !frame.current || event.source !== frame.current.contentWindow) return;
      const data = event.data;
      if (data?.type !== "shadowfox-tracker" || !["ready","unavailable"].includes(data.status)) return;
      if (disposed || port) return;
      clearTimers();
      if (data.status === "unavailable") return failed("unavailable");
      if (data.status === "ready") {
        const channel = new MessageChannel();
        port = channel.port1;
        bindInventory(account, port, report);
        frame.current.contentWindow?.postMessage({ type: "vault-inventory" }, tracker, [channel.port2]);
      }
      setStatus(data.status);
    }
    window.addEventListener("message", receive);
    // A storage namespace only. Never send a Supabase token, email or sync key.
    async function start() {
      const bytes = new TextEncoder().encode("shadowfox/tims-vault/v1/" + account);
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      if (disposed) return;
      setScope(Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join(""));
      slow=window.setTimeout(()=>setStatus("slow"),12000);
      timer=window.setTimeout(()=>failed("timeout"),trackerStartupMs);
    }
    start().catch(() => { if (!disposed) setStatus("unavailable"); });
    return () => {
      disposed = true;
      port?.close();
      window.removeEventListener("message", receive);
      clearTimers();
    };
  }, [account, attempt, report]);

  return <section className={styles.section} aria-labelledby="tims-heading">
    <div className={styles.heading}>
      <h1 id="tims-heading">Tim Horton Collections</h1>
    </div>
    <details className={styles.help}>
      <summary>Automatic account sync</summary>
      <p>Open Tim Hortons under the same Vault account on each device. Card quantities and hidden collections and subsets sync here automatically. Photos, sales and custom lists stay in this browser. The separate tracker still uses its own private key.</p>
      <a href={tracker + "/"} target="_blank" rel="noopener noreferrer">Separate tracker ↗</a>
    </details>
    {status === "loading" && <p role="status">{retried.current?"Trying the tracker again…":"Opening your tracker…"}</p>}
    {status === "slow" && <p role="status">Still loading your collections. You can leave this tab open.</p>}
    {(status === "unavailable" || status === "timeout") && <div className="panel" role="alert">
      <p>{status==="timeout"?"The tracker is taking longer than expected. Check your connection or try again.":"The tracker couldn’t finish starting. Try again or contact support if this continues."}</p>
      <button className="btn ghost" onClick={()=>restart(false)}>Try again</button>
    </div>}
    {scope && <iframe key={attempt} ref={frame} title="Tim Hortons hockey card tracker"
      loading="eager"
      className={styles.tracker} src={tracker + "/?accountSync=1&vault=" + scope}
      referrerPolicy="no-referrer" allow="clipboard-write"
      sandbox="allow-forms allow-scripts allow-same-origin allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox"
      hidden={status !== "ready"} />}
  </section>;
}

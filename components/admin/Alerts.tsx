"use client";
import Link from "next/link";
import {useCallback,useEffect,useState} from "react";
import {usePathname} from "next/navigation";
import {adminRequest} from "@/lib/admin-request";
import {labels,openCount,type Incident,type Report} from "@/lib/incident-types";

export default function Alerts({compact=false}:{compact?:boolean}){
  const path=usePathname();
  const hidden=compact&&path==="/admin/system";
  const [data,setData]=useState<Report|null>(null);
  const [warning,setWarning]=useState("");
  const [busy,setBusy]=useState(false);
  const check=useCallback(async()=>{
    if(hidden||!navigator.onLine)return;
    try{
      const next:Report=await adminRequest("/api/admin/alerts");
      setData(old=>old&&old.checked>next.checked?old:next);
      setWarning("");
    }catch{setWarning("Could not check administrator alerts.");}
  },[hidden]);
  useEffect(()=>{
    if(hidden)return;
    void check();
    const tick=()=>{if(!document.hidden)void check();};
    const timer=setInterval(tick,60000);
    document.addEventListener("visibilitychange",tick);
    window.addEventListener("online",tick);window.addEventListener("vault-support-changed",tick);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",tick);window.removeEventListener("online",tick);window.removeEventListener("vault-support-changed",tick);};
  },[check,hidden]);
  async function change(item?:Incident){
    setBusy(true);
    try{
      await adminRequest("/api/admin/alerts",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(item?{action:"ack",code:item.code,observed:item.last_seen}:{action:"test"})});
      await check();
    }catch{setWarning("Could not update alerts. Try again shortly.");}
    finally{setBusy(false);}
  }
  if(hidden)return null;
  const count=data?openCount(data):0;
  if(compact)return count||warning?<div className="workflowNotice" role="alert">
    <Link className="vaultTextLink" href="/admin/system#alerts">{warning||count+" open administrator "+(count===1?"alert":"alerts")} · Review</Link>
  </div>:null;
  return <section className="panel" id="alerts" style={{scrollMarginTop:90}}>
    <h2>Administrator alerts</h2>
    {warning?<p role="alert">{warning}</p>:!data?<p>Checking alerts…</p>:
      <p role="status">{count?count+" open":"No open alerts"} · Checked {new Date(data.checked).toLocaleTimeString()}</p>}
    {data?.problems.map(p=><p role="alert" className="workflowNotice" key={p}>{p} {p.startsWith("Open support")&&<a className="vaultTextLink" href="#support">Review inbox</a>}</p>)}
    {data?.incidents.filter(i=>!i.acknowledged).map(i=><div key={i.code} className="workflowNotice">
      <strong>{labels[i.code]}</strong>
      <p>Last seen {new Date(i.last_seen).toLocaleString()} · {i.occurrences} grouped {i.occurrences===1?"report":"reports"}</p>
      <button className="btn ghost" disabled={busy} onClick={()=>void change(i)}>Acknowledge</button>
    </div>)}
    <p className="helperText">Checks every minute while open. Repeated errors are grouped. Acknowledging an alert clears it until the next error. Backup and storage warnings clear when healthy.</p>
    <div className="buttonRow">
      <button className="btn ghost" disabled={busy} onClick={()=>void check()}>Refresh alerts</button>
      <button className="btn ghost" disabled={busy} onClick={()=>void change()}>Create test alert</button>
    </div>
    {data?.incidents.some(i=>i.acknowledged)&&<details><summary>Recently acknowledged</summary>
      {data.incidents.filter(i=>i.acknowledged).map(i=><p key={i.code}>{labels[i.code]} · {new Date(i.acknowledged!).toLocaleString()}</p>)}
    </details>}
  </section>;
}

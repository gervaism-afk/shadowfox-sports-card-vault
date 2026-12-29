"use client";

import Link from "next/link";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";
import css from "./beta-command.module.css";

type Tester={username:string; joined:string; seen:string|null; cards:number; scans:number};
type Snapshot={
  mode:"invite"|"open"|"closed"; checked:string; started:string|null;
  accepted:number;sent:number;failed:number;available:number;pending:number;
  bugs:number;feedback:number;dbBytes:number;backup:string|null;roster:Tester[];
};
const date=(value:string)=>new Date(value).toLocaleString("en-CA",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
const days=86400000;
const goal=5;
const count=(n:number,label:string)=>n.toLocaleString()+" "+label+(n===1?"":"s");

export default function BetaCommand({refresh}:{refresh:number}) {
 const [report,setReport]=useState<Snapshot>();
 const [health,setHealth]=useState("Checking");
 const [error,setError]=useState(false);
 const [filter,setFilter]=useState("All");
 useEffect(()=>{
   const ctrl=new AbortController();
   let ended=false;
   setError(false);setHealth("Checking");
   const timer=setTimeout(()=>ctrl.abort(),15000);
   async function load(){
     const result=await supabase!.rpc("beta_command").abortSignal(ctrl.signal);
     if(result.error||!Array.isArray(result.data?.roster))throw Error();
     if(!ended)setReport(result.data);
   }
   async function inspect(){
     const response=await fetch("/api/health",{cache:"no-store",signal:ctrl.signal});
     const value=(await response.text()).trim();
     if(!ended)setHealth(response.ok&&value==="VAULT_OK"?"Healthy":value==="VAULT_ATTENTION"?"Needs attention":"Unavailable");
   }
   void Promise.all([load().catch(()=>{if(!ended)setError(true)}),inspect().catch(()=>{if(!ended)setHealth("Unavailable")})])
     .finally(()=>clearTimeout(timer));
   return ()=>{ended=true;clearTimeout(timer);ctrl.abort()};
 },[refresh]);
 const d=report;
 if(!d)return <section className={css.panel}><h2>Beta Command Centre</h2>
   <p role="status">{error?"Beta statistics unavailable. Use Refresh to retry.":"Loading beta activity…"}</p>
   <Link href="/admin/beta">Manage invitations and reports</Link></section>;
 const now=Date.parse(d.checked);
 const active=(r:Tester)=>r.seen!==null&&now-Date.parse(r.seen)<7*days;
 const joined=d.roster.length;
 const recent=d.roster.filter(active).length;
 const shown=d.roster.filter(r=>filter==="All"||(filter==="Active")===active(r));
 const total=(key:"cards"|"scans")=>d.roster.reduce((sum,row)=>sum+row[key],0);
 const day=d.started?1+Math.floor((now-Date.parse(d.started))/days):0;
 return <section className={css.panel} aria-labelledby="command-title">
   <div className={css.row}>
     <div><div className={css.kicker}>Registration · {{invite:"Invitation only",open:"Public",closed:"Paused"}[d.mode]}</div>
       <h2 id="command-title">Beta Command Centre</h2></div>
     <Link className="btn primary" href="/admin/beta">Manage invitations</Link>
   </div>
   {error&&<p role="alert">Refresh failed. Showing the last successful report.</p>}
   <div className={css.progress}>
     <div className={css.row}><strong>{joined} of {goal} testers joined</strong><span>{day===0?"14-day trial starts when the first tester joins":day<=14?"Day "+day+" of 14":"14-day trial complete · Review feedback"}</span></div>
     <progress value={Math.min(joined,goal)} max={goal} aria-label="Initial recruitment goal"/>
   </div>
   <div className={css.grid}>
     <Link href="/admin/beta"><span>Invitations</span><b>{d.sent} sent</b><small>{d.accepted} accepted · {d.pending} pending</small><small>{d.available} available codes</small></Link>
     <a href="#tester-list" onClick={()=>{const el=document.getElementById("tester-list") as HTMLDetailsElement;if(el)el.open=true}}>
       <span>Last 7 days</span><b>{recent} active</b><small>{joined-recent} inactive</small></a>
     <div><span>Tester cards</span><b>{total("cards").toLocaleString()}</b><small>{count(total("scans"),"completed scan")}</small></div>
     <Link href="/admin/beta#inbox"><span>Open reports</span><b className={d.bugs?css.warn:""}>{count(d.bugs,"bug")}</b><small>Feedback · {d.feedback}</small><small>View inbox →</small></Link>
   </div>
   {d.failed>0&&<Link className={css.warn} href="/admin/beta">{d.failed} invitation emails need a delivery check →</Link>}
   <Link className={css.health} href="/admin/system">
     <strong className={health==="Healthy"?css.ok:css.warn}>App · {health}</strong>
     <span>Database · {(d.dbBytes/1048576).toFixed(1)} MB</span>
     <span>Last backup · {d.backup?date(d.backup):"None recorded"}</span>
     <strong>System status →</strong>
   </Link>
   <details id="tester-list" className={css.details}>
     <summary>Tester activity ({joined})</summary>
     {joined>0?<><label>Show testers <select className="input" value={filter} onChange={e=>setFilter(e.target.value)}>{["All","Active","Inactive"].map(v=><option key={v}>{v}</option>)}</select></label>
       {shown.map(r=><div key={r.username} className={css.tester}>
         <strong>{r.username}</strong><span className={active(r)?css.ok:""}>{active(r)?"Active":"Inactive"}</span>
         <span>{count(r.cards,"card")} · {count(r.scans,"scan")}</span><span>{r.seen?"Last activity "+date(r.seen):"No recorded activity"}</span>
       </div>)}
       {!shown.length&&<p>No testers match this filter.</p>}</>:<p>No one has joined yet. Send an invitation to start the trial.</p>}
     <p>Active means a sign-in, card edit, sync check-in, scan or report in the past seven days. Tester cards count retained Vault entries added after joining. Scans count reported AI and text results since tracking began on December 29, 2026.</p>
     <p>Sent counts successful email requests, including older invitations. Accepted includes shared links. The recruitment goal counts current invited accounts. The 14-day window is for review only and never changes registration.</p>
   </details>
   <small>Updated {date(d.checked)} · Use Refresh above for the latest activity.</small>
 </section>
}

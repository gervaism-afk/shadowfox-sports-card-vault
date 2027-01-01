"use client";

import LaunchReadiness from "./LaunchReadiness";
import type {Readiness} from "@/lib/beta-readiness";
import {TesterChecklist,type Checklist} from "../BetaChecklist";
import Link from "next/link";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";
import css from "./beta-command.module.css";

type Tester={checklist?:Checklist;welcome_status?:"pending"|"seen"|"dismissed"|null; welcome_seen_at?:string|null; id:string;username:string; joined:string|null; seen:string|null; cards:number; saved:number; scans:number; feedback:number; bugs:number};
type Snapshot={
  readiness?:Readiness;
  mode:"invite"|"open"|"closed"; checked:string; started:string|null;
  accepted:number;sent:number;failed:number;available:number;pending:number;
  bugs:number;feedback:number;dbBytes:number;backup:string|null;roster:Tester[];people?:Tester[];
};
const date=(value:string)=>new Date(value).toLocaleString("en-CA",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
const days=86400000;
const goal=5;
const count=(n:number,label:string)=>n.toLocaleString()+" "+label+(n===1?"":"s");

function WelcomeStatus({tester:r}:{tester:Tester}){
 if(!r.welcome_status)return null;
 return r.welcome_status==="pending" ? <small>Welcome · Pending</small> :
   <small><b className={css.ok}>Welcome · Seen</b>{r.welcome_seen_at && <> · <time dateTime={r.welcome_seen_at}>{date(r.welcome_seen_at)}</time></>}</small>;
}

export default function BetaCommand({refresh}:{refresh:number}) {
 const [report,setReport]=useState<Snapshot>();
 const [health,setHealth]=useState("Checking");
 const [error,setError]=useState(false);
 const [filter,setFilter]=useState("All");
 const [search,setSearch]=useState("");
 const [busy,setBusy]=useState("");
 const [message,setMessage]=useState("");
 const [saving,setSaving]=useState(false);
 const [offline,setOffline]=useState(false);
 async function toggle(person:Tester){
   if(busy)return;
   setSaving(true);setBusy(person.id);setMessage("");
   try{
     const {error}=await supabase!.rpc("beta_participation",{
       target:person.id, include_tester:!person.joined, previous_joined:person.joined
     }).abortSignal(AbortSignal.timeout(12000));
     if(error)throw Error();
     setMessage(person.username+(person.joined?" excluded from beta testing.":" included in beta testing."));
   }catch{setMessage("Couldn’t confirm this change. Check the updated list before trying again.")}
   finally{setSaving(false)}
 }
 useEffect(()=>{
   if(saving)return;
   let ended=false;
   let request:AbortController|undefined;
   let timer:ReturnType<typeof setTimeout>;
   let lastSuccess=0;
   const interval=60_000;
   function schedule(){
     clearTimeout(timer);
     setOffline(!navigator.onLine);
     if(document.hidden || !navigator.onLine || request)return;
     // Coalesce rapid tab switches while catching up after a longer absence.
     const age=Date.now()-lastSuccess;
     if(lastSuccess && age>=0 && age<10_000)timer=setTimeout(update,interval-age);
     else void update();
   }
   async function update(){
     if(ended || document.hidden || !navigator.onLine || request)return;
     const ctrl=new AbortController();
     request=ctrl;
     const timeout=setTimeout(()=>ctrl.abort(),15_000);
     async function load(){
       const result=await supabase!.rpc("beta_command").abortSignal(ctrl.signal);
       if(result.error||!Array.isArray(result.data?.roster))throw Error();
       if(!ended){
         lastSuccess=Date.now();
         setReport(result.data);
         setError(false);
       }
     }
     async function inspect(){
       const response=await fetch("/api/health",{cache:"no-store",signal:ctrl.signal});
       const value=(await response.text()).trim();
       if(!ended)setHealth(response.ok&&value==="VAULT_OK"?"Healthy":value==="VAULT_ATTENTION"?"Needs attention":"Unavailable");
     }
     await Promise.all([
       load().catch(()=>{if(!ended)setError(true)}).finally(()=>{if(!ended)setBusy("")}),
       inspect().catch(()=>{if(!ended)setHealth("Unavailable")})
     ]);
     clearTimeout(timeout);
     request=undefined;
     if(!ended && !document.hidden && navigator.onLine)timer=setTimeout(update,interval);
   }
   document.addEventListener("visibilitychange",schedule);
   window.addEventListener("online",schedule);
   window.addEventListener("offline",schedule);
   schedule();
   return ()=>{
     ended=true;
     clearTimeout(timer);
     request?.abort();
     document.removeEventListener("visibilitychange",schedule);
     window.removeEventListener("online",schedule);
     window.removeEventListener("offline",schedule);
   };
 },[refresh,saving]);
 const d=report;
 if(!d)return <section className={css.panel}><h2>Beta Command Centre</h2>
   <p role="status">{offline?"Offline. Updates resume when you reconnect.":error?"Beta statistics unavailable. Retrying automatically.":"Loading beta activity…"}</p>
   <Link href="/admin/beta">Manage invitations and reports</Link></section>;
 const now=Date.parse(d.checked);
 const active=(r:Tester)=>r.seen!==null&&now-Date.parse(r.seen)<7*days;
 const joined=d.roster.length;
 const welcomes=d.roster.filter(r=>r.welcome_status);
 const seenCount=welcomes.filter(r=>r.welcome_status!=="pending").length;
 const people=d.people?.filter(r=>r.username.toLowerCase().includes(search.trim().toLowerCase()));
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
   <LaunchReadiness data={d} health={health} goal={goal} stale={error||offline}/>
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
   {welcomes.length>0&&<div className={css.row}>
     <strong>Welcome message</strong>
     <span>Seen by {seenCount} of {welcomes.length}</span>
   </div>}
   {people&&<details className={css.details}>
     <summary>Existing Users ({d.people!.length})</summary>
     <p>Include a collector without sending an invitation or changing their account. Excluding them stops beta tracking and removes them from the totals. Administrators are always excluded.</p>
     {d.people!.length>5&&<input className="input" type="search" placeholder="Find a collector" aria-label="Find a collector" value={search} onChange={e=>setSearch(e.target.value)}/>}
     {message&&<p role="status">{message}</p>}
     {people.map(r=><div className={css.person} key={r.id}>
       <div>
         <strong>{r.username}</strong> <span className={r.joined?css.ok:""}>{r.joined?"In beta":"Outside beta"}</span>
         <WelcomeStatus tester={r}/>
         <small>{active(r)?"Active":"Inactive"} · {r.seen?date(r.seen):"No activity recorded"}</small>
         <small>{count(r.saved,"saved card")} · Feedback {r.feedback} · Bugs {r.bugs}</small>
         <small>Beta · {count(r.cards,"card")} · {count(r.scans,"scan")}</small>
       </div>
       <button className={r.joined?"btn ghost":"btn primary"} disabled={!!busy||error||offline}
         aria-label={(r.joined?"Exclude ":"Include ")+r.username+(r.joined?" from beta":" in beta")}
         onClick={()=>toggle(r)}>{busy===r.id?"Updating…":r.joined?"Exclude":"Include"}</button>
     </div>)}
     {!people.length&&<p>{search?"No matching collectors.":"No collector accounts yet."}</p>}
     <p>Saved cards and reports cover the full account history. Beta counts include only saved entries added and scans reported during participation. Previous beta periods are preserved.</p>
   </details>}
   <details id="tester-list" className={css.details}>
     <summary>Tester activity ({joined})</summary>
     {joined>0?<><p>Testers mark their own results. Expand a checklist to see completed, blocked and remaining tasks.</p><label>Show testers <select className="input" value={filter} onChange={e=>setFilter(e.target.value)}>{["All","Active","Inactive"].map(v=><option key={v}>{v}</option>)}</select></label>
       {shown.map(r=><div key={r.id??r.username} className={css.tester}>
         <strong>{r.username}</strong><span className={active(r)?css.ok:""}>{active(r)?"Active":"Inactive"}</span>
         <WelcomeStatus tester={r}/>
         <span>{count(r.cards,"card")} · {count(r.scans,"scan")}</span><span>{r.seen?"Last activity "+date(r.seen):"No recorded activity"}</span>
         {r.checklist&&<TesterChecklist name={r.username} items={r.checklist}/>}
       </div>)}
       {!shown.length&&<p>No testers match this filter.</p>}</>:<p>Include an existing collector or send an invitation to add a tester.</p>}
     <p>Active means a sign-in, card edit, sync check-in, scan or report in the past seven days. Tester cards count retained Vault entries added after joining. Scans count reported AI and text results since tracking began on December 29, 2026.</p>
     <p>Sent counts successful email requests, including older invitations. Accepted includes shared links. The recruitment goal counts current testers. The 14-day window is for review only and never changes registration.</p>
   </details>
   <small>Updated {date(d.checked)} · {offline?"Offline · Updates paused":"Updates automatically every minute while visible."}</small>
 </section>
}

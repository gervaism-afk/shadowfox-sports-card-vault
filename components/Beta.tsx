"use client";

import {useEffect, useState} from "react";
import BetaChecklist from "./BetaChecklist";
import Link from "next/link";
import {useAuth} from "./AuthProvider";
import {supabase} from "@/lib/supabase";
import BetaEmail,{DeliveryStatus,type Mailbox} from "./BetaEmail";
import Guide from "./Guide";
import guide from "./guide.module.css";
import css from "./beta.module.css";

type Report = {id:string;kind:"bug"|"feedback";subject:string;details:string;device:string;created:string;status:string;username?:string};
type Invite = {code:string;expires:string;redeemed?:string;revoked?:string;username?:string};
type Data = {mode:string;reports:Report[];invites:Invite[];issued?:string};
const modes = {open:"Open",invite:"Invitation only",closed:"Paused"};
const descriptions = {open:"Anyone can create an account.",invite:"A valid single-use code is required to create an account.",closed:"No new accounts can be created, even with a code."};
const statuses = ["New","In review","Resolved"];
const date = (value:string) => new Date(value).toLocaleString();
const state = (i:Invite) => i.redeemed ? "Used" : i.revoked ? "Revoked" : Date.parse(i.expires)<=Date.now() ? "Expired" : "Available";

export default function Beta({admin=false}:{admin?:boolean}){
  const {user,loading}=useAuth();
  if(admin)return <article className={guide.guide}>
    <h1 className="pageTitle">Beta Management Centre</h1>
    <p className={guide.lead}>Control new signups, manage invitations and review reports from collectors.</p>
    {user&&<Workspace key={user.id} admin/>}
  </article>;
  return <Guide title="Feedback & bugs" intro="Help improve Card Vault. Only you and Vault administrators can see your reports.">
    {loading ? <p role="status">Loading…</p> : !user ?
      <p><Link href="/login?next=beta">Log in</Link> to continue. For sign-in problems, <Link href="/help/contact">contact support</Link>.</p> :
      <><BetaChecklist key={user.id}/><Workspace key={user.id} admin={admin}/></>}
  </Guide>;
}

function Workspace({admin}:{admin:boolean}){
  const [box,setBox]=useState<Mailbox>();
  const [data,setData]=useState<Data>();
  useEffect(()=>{
    if(!admin&&data&&window.location.hash==="#send-report")document.getElementById("send-report")?.scrollIntoView();
    if(admin&&data&&window.location.hash==="#inbox")
      document.getElementById("inbox")?.scrollIntoView({block:"start"});
  },[admin,!!data]);
  const [busy,setBusy]=useState(true);
  const [message,setMessage]=useState("");
  const [kind,setKind]=useState("feedback");
  const [filter,setFilter]=useState("All");
  const [showHistory,setHistory]=useState(false);
  const [choice,setChoice]=useState<keyof typeof modes>("open");

  async function run(action="list",payload:Record<string,string>={}){
    setBusy(true);
    setMessage("");
    try{
      if(!supabase)throw Error();
      const result=admin ? await supabase.rpc("beta_admin",{action,payload}) :
        await supabase.rpc("beta_reports",{submission:action==="submit"?payload:null});
      if(result.error){
        const error=result.error;
        setMessage(error.code==="42501"?"Administrator access required.":error.message.includes("limit reached")?
          "You can send five reports per hour. Please try again later.":
          error.message.includes("changed")?"Someone already changed this item. Refresh before trying again.":"Could not complete the request. Refresh to check the latest status.");
        return false;
      }
      if(admin){
        if(!result.data?.mode) throw Error();
        setData(result.data);
        setChoice(result.data.mode);
      }else{
        if(!Array.isArray(result.data))throw Error();
        setData({mode:"",invites:[],reports:result.data});
      }
      if(action!=="list")setMessage(({issue:"Code generated. Copy it to share privately.",revoke:"Code revoked.",mode:"Registration updated.",submit:"Report sent. Track it under My reports.",status:"Report updated."} as Record<string,string>)[action]);
      return true;
    }catch{
      setMessage("Could not reach the Vault. Check your connection and refresh.");
      return false;
    }finally{setBusy(false)}
  }
  useEffect(()=>{
    if(!admin && new URLSearchParams(window.location.search).get("type")==="bug")setKind("bug");
    void run();
  },[]);
  const invites=data?.invites??[];
  const available=invites.filter(i=>state(i)==="Available");
  const reports=data?.reports??[];
  const visible=reports.filter(r=>filter==="All"||r.kind===filter||r.status===filter);
  return <>
    <div className={css.row}>
      <Link href={admin?"/admin":"/help"}>{admin?"Admin dashboard":"Help Centre"}</Link>
      <button className="btn secondary" disabled={busy} onClick={()=>run()}>Refresh</button>
    </div>
    {busy&&!data&&<p role="status">Loading…</p>}
    {data&&admin&&<>
      <section className={css.panel}>
        <div className={css.row}><h2>Registration</h2><span className={css.tag}>Live · {modes[data.mode as keyof typeof modes]}</span></div>
        <p>Existing collectors can always log in.</p>
        <label>New accounts
          <select disabled={busy} value={choice} onChange={e=>setChoice(e.target.value as keyof typeof modes)}>
            {Object.entries(modes).map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <p>{descriptions[choice]}</p>
        <button className="btn primary" disabled={busy||data.mode===choice} onClick={()=>{
          if(window.confirm(descriptions[choice]+" Apply this change to the live Vault?"))void run("mode",{mode:choice,previous:data.mode});
        }}>Save registration</button>
      </section>
      <BetaEmail codes={available} mode={data.mode} box={box} setBox={setBox} revision={data}/>
      <section className={css.panel}>
        <div className={css.row}><h2>Invitation codes</h2><button className="btn primary" disabled={busy} onClick={()=>run("issue")}>Generate code</button></div>
        <p>Each code lasts 14 days and works once in invitation-only mode. Copy a private invite link for each tester. It opens Create Account with their code filled in. Anyone with the link can use it until the code expires or is revoked.</p>
        <p>{available.length} available · {invites.filter(i=>i.redeemed).length} used</p>
        {(showHistory?invites:available).map(i=><div key={i.code} className={css.item}>
          <span className={css.tag}>{state(i)}</span> · {i.redeemed ? (i.username||"Collector")+" · "+date(i.redeemed) : i.revoked ? date(i.revoked) : "Expiry "+date(i.expires)}
          <code>{i.code}</code>
          <DeliveryStatus delivery={box?.history.find(d=>d.code===i.code)}/>
          {state(i)==="Available"&&<div className={css.row}>
            <button className="btn primary" onClick={async()=>{
              const link="https://www.shadowfoxcards.ca/login#invite="+i.code;
              try{
                await navigator.clipboard.writeText(link);
                setMessage("Invite link copied. Send it privately to one tester.");
              }catch{
                window.prompt("Copy this private invite link",link);
              }
            }}>Copy invite link</button>
            <button className="btn secondary" onClick={async()=>{
              try{await navigator.clipboard.writeText(i.code);setMessage("Invitation code copied.")}
              catch{setMessage("Select the code above and copy it manually.")}
            }}>Copy code</button>
            <button className="btn secondary" disabled={busy} onClick={()=>{if(confirm("Revoke this invitation permanently?"))void run("revoke",{code:i.code})}}>Revoke</button>
          </div>}
        </div>)}
        {invites.length>available.length&&<button className="btn secondary" onClick={()=>setHistory(!showHistory)}>{showHistory?"Hide history":"Show history"}</button>}
      </section>
    </>}
    {!admin&&<section className={css.panel}>
      <h2 id="send-report">Send a report</h2>
      <form onSubmit={async e=>{
        e.preventDefault();
        const form=e.currentTarget;
        const fields=Object.fromEntries(new FormData(form)) as Record<string,string>;
        if(fields.subject.trim().length<3||fields.details.trim().length<10){setMessage("Enter a title of at least 3 characters and details of at least 10 characters.");return;}
        if(await run("submit",fields)){form.reset();setFilter("All");}
      }}>
        <fieldset disabled={busy}>
          <label>Report type<select name="kind" value={kind} onChange={e=>setKind(e.target.value)}>
            <option value="feedback">Feedback or suggestion</option><option value="bug">Bug report</option>
          </select></label>
          <label>Title<input required minLength={3} maxLength={100} name="subject" placeholder={kind==="bug"?"What went wrong?":"What would you change?"}/></label>
          <label>{kind==="bug"?"Steps, expected result and what happened":"Tell us more"}
            <textarea required name="details" minLength={10} maxLength={2500} rows={5} placeholder={kind==="bug"?"Which screen were you on? What did you tap? What did you see?":"How would this help you collect?"}/>
          </label>
          <label>Device and browser (optional)<input name="device" maxLength={100} placeholder="e.g. iPhone · Safari"/></label>
          <p>Leave out passwords, invitation codes and private account details.</p>
          <button className="btn primary">{kind==="bug"?"Submit bug":"Send feedback"}</button>
        </fieldset>
      </form>
    </section>}
    {data&&<section className={css.panel}>
      <h2 id="inbox" style={{scrollMarginTop:100}}>{admin?"Tester inbox":"My reports"}</h2>
      <p>{reports.filter(r=>r.status==="New").length} new · {reports.filter(r=>r.kind==="bug").length} bugs · {reports.filter(r=>r.kind==="feedback").length} suggestions</p>
      <label>Show reports<select value={filter} onChange={e=>setFilter(e.target.value)}>
        <option>All</option><option value="bug">Bugs</option><option value="feedback">Feedback</option>
        {statuses.map(s=><option key={s}>{s}</option>)}
      </select></label>
      {!visible.length&&<p>No reports in this view.</p>}
      {visible.map(r=><details key={r.id}>
        <summary><span className={css.tag}>{r.kind==="bug"?"Bug":"Feedback"} · {r.status}</span><br/>{r.subject}</summary>
        <div className={css.item}>
          <small>{admin&&(r.username||"Collector")+" · "}{date(r.created)} {r.device&&" · "+r.device}</small>
          <p>{r.details}</p>
          {admin&&<label>Report status<select disabled={busy} value={r.status} onChange={e=>run("status",{id:r.id,status:e.target.value,previous:r.status})}>
            {statuses.map(s=><option key={s}>{s}</option>)}
          </select></label>}
        </div>
      </details>)}
    </section>}
    {message&&<div className={css.notice} role="status">{message}</div>}
  </>;
}

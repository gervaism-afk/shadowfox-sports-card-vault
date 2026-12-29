"use client";

import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";
import {invitationHtml,invitationSubject,invitationText,validInvitation} from "@/lib/beta-email";
import css from "./beta.module.css";

type Delivery={code:string;tester:string;email:string;started:string;state:"sent"|"sending"|"failed"|"unknown"};
export type Mailbox={from:string;history:Delivery[]};
type Code={code:string;expires:string};
const labels={sent:"Accepted by email service",sending:"Sending",failed:"Rejected",unknown:"Delivery unconfirmed"};

async function request(body?:object){
  const session=(await supabase?.auth.getSession())?.data.session;
  if(!session)throw Error("Please sign in again.");
  const response=await fetch("/api/admin/beta-email",{
    method:body?"POST":"GET",cache:"no-store",
    headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},
    body:body?JSON.stringify(body):undefined
  });
  const result=await response.json();
  if(!response.ok)throw Error(result.error||"Email unavailable. Refresh to check the latest status.");
  return result;
}

export default function BetaEmail({codes,mode,box,setBox,revision}:{
  codes:Code[];mode:string;box?:Mailbox;setBox:(value:Mailbox)=>void;revision:unknown;
}){
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [tester,setTester]=useState("");
  const [email,setEmail]=useState("");
  const [selection,setSelection]=useState("");
  const [preview,setPreview]=useState(false);
  const [settings,setSettings]=useState(false);
  useEffect(()=>{
    let live=true;
    request().then(data=>{if(live)setBox(data)}).catch(()=>{if(live)setNotice("Email setup unavailable. Refresh to try again.")});
    return ()=>{live=false};
  },[revision,setBox]);
  const available=codes.filter(i=>!box?.history.some(d=>d.code===i.code&&d.state!=="failed"));
  const selected=selection?available.find(i=>i.code===selection):available[0];
  const recipient={tester:tester.trim(),email:email.trim(),code:selected?.code};
  const text=selected?invitationText(recipient.tester,selected.code,selected.expires):"";
  async function act(payload:{action:string;[key:string]:unknown}){
    if(busy)return;
    setBusy(true);setNotice("");
    try{
      await request(payload);
      if(payload.action==="send"){
        setNotice("Invitation accepted by the email service for "+recipient.email+".");
        setTester("");setEmail("");setSelection("");setPreview(false);
      }else{
        setSettings(false);
        setNotice(payload.action==="configure"?"Sender saved. Delivery is checked when you send.":"Sender disconnected.");
      }
    }catch(error){
      setNotice(error instanceof Error?error.message:"Refresh and check delivery status.");
    }finally{
      try{setBox(await request())}catch{setNotice("Refresh to verify the latest email status before trying again.")}
      setBusy(false);
    }
  }
  return <section className={css.panel}>
    <div className={css.row}>
      <h2>Email a tester</h2>
      {box&&<button className="btn secondary" disabled={busy} onClick={()=>setSettings(!settings)}>
        {settings?"Close setup":box.from?"Sender settings":"Set up sender"}
      </button>}
    </div>
    {box&&<p>{box.from?"From "+box.from:"Connect a sender once for direct email, or prepare a draft in your mail app."}</p>}
    {settings&&<form onSubmit={e=>{
      e.preventDefault();
      const fields=new FormData(e.currentTarget);
      void act({action:"configure",from:String(fields.get("from")).trim(),key:String(fields.get("key")).trim()});
    }}>
      <p>Use a sender on a <a href="https://resend.com/domains" target="_blank" rel="noreferrer">verified Resend domain</a> and a <a href="https://resend.com/api-keys" target="_blank" rel="noreferrer">sending-only API key</a> for that domain. The key is encrypted on the server.</p>
      <label>Sender email<input required type="email" name="from" defaultValue={box?.from} maxLength={254}/></label>
      <label>Resend API key<input required type="password" name="key" autoComplete="new-password" maxLength={164}/></label>
      <div className={css.row}>
        <button disabled={busy} className="btn primary">Save sender</button>
        {box?.from&&<button type="button" disabled={busy} className="btn secondary" onClick={()=>{if(confirm("Disconnect the shared sender? This stops both password reset emails and beta invitations."))void act({action:"disconnect"})}}>Disconnect</button>}
      </div>
      <p>This sender delivers both beta invitations and password reset emails.</p>
    </form>}
    {box&&!settings&&(mode!=="invite"?<p>Choose Invitation only under Registration to send links.</p>:
      !available.length?<p>Generate a new invitation code below to get started.</p>:
      <form onSubmit={e=>{
        e.preventDefault();
        if(!selected||!validInvitation(recipient)){setNotice("Check the tester’s name and email, then select an available code.");return;}
        if(!preview){setNotice("");setPreview(true);return}
        if(box.from)void act({action:"send",...recipient});
      }}>
        <fieldset disabled={busy}>
          {preview&&selected?<div className={css.item}>
            <strong>To {recipient.email}</strong>
            <p>{invitationSubject}</p>
            {box.from ? <iframe title="Invitation email preview" sandbox="" tabIndex={-1}
              className={css.emailPreview} srcDoc={invitationHtml(recipient.tester,selected.code,selected.expires)}/> : <p>{text}</p>}
            <div className={css.row}>
              <button className="btn secondary" type="button" onClick={()=>setPreview(false)}>Edit invitation</button>
              {box.from?<button className="btn primary" type="submit">{busy?"Sending…":"Send invitation"}</button>:
                <a href={"mailto:"+recipient.email+"?subject="+encodeURIComponent(invitationSubject)+"&body="+encodeURIComponent(text)}>Open email draft</a>}
            </div>
            {!box.from&&<small>Send the draft from your email app. Drafts are not tracked here.</small>}
          </div>:<>
            <label>Tester name<input autoComplete="off" required maxLength={80} value={tester} onChange={e=>setTester(e.target.value)}/></label>
            <label>Tester email<input autoComplete="off" type="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>
            <label>Available invitation code<select value={selected?.code||""} onChange={e=>setSelection(e.target.value)}>
              {!selected&&<option value="">Choose another code</option>}
              {available.map(i=><option key={i.code} value={i.code}>{i.code}</option>)}
            </select></label>
            <p>Choose a code you haven’t shared manually. Anyone with its link can use it once.</p>
            <button className="btn primary" type="submit">Preview invitation</button>
          </>}
        </fieldset>
      </form>)}
    {notice&&<p role="status">{notice}</p>}
  </section>;
}

export function DeliveryStatus({delivery}:{delivery?:Delivery}){
  if(!delivery)return null;
  return <p><strong>{delivery.tester}</strong> · {delivery.email}<br/>
    {labels[delivery.state]} · {new Date(delivery.started).toLocaleString()}</p>;
}

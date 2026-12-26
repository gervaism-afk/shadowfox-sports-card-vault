"use client";
import {useState,useRef,type FormEvent} from "react";
import Link from "next/link";
import {topics,validateRequest} from "@/lib/support";
export default function ContactForm(){
 const lock=useRef(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[receipt,setReceipt]=useState("");
 async function send(e:FormEvent<HTMLFormElement>){
   e.preventDefault();
   if(lock.current)return;
   const input=Object.fromEntries(new FormData(e.currentTarget));
   if(!validateRequest(input)){setError("Check your email and write at least 10 characters about your request.");return;}
   lock.current=true;setBusy(true);setError("");
   try{
     const res=await fetch("/api/contact",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input),signal:AbortSignal.timeout(20000)});
     if(res.status===429){setError("Too many requests. Please try again later.");return;}
     const result=await res.json();
     if(!res.ok||!result.reference)throw Error();
     setReceipt(result.reference.slice(0,8));
   }catch{setError("We couldn’t confirm delivery. Check your connection. Your text is still here.");}
   finally{lock.current=false;setBusy(false);}
 }
 return receipt?<section className="panel" role="status"><h2>Request received</h2><p>Keep reference <strong>{receipt}</strong> for follow-up. Watch your email for a reply.</p><Link href="/help">Back to Help Centre</Link></section>:
 <form className="panel" onSubmit={send}>
   <label>Topic<select name="topic" className="input" defaultValue="account">{Object.entries(topics).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
   <label>Reply email<input className="input" name="email" type="email" required autoComplete="email" maxLength={254}/></label>
   <input hidden name="website" tabIndex={-1} autoComplete="off"/>
   <label>How can we help?<textarea className="input" name="message" rows={6} minLength={10} maxLength={2000} required aria-describedby="safety"/></label>
   <p id="safety">Use 10–2,000 characters. Leave out passwords, reset links, sync keys and payment details. Account changes require separate verification.</p>
   <p>We use your message and email to handle this request. Requests stay in the inbox system for up to 90 days. Read the <Link href="/privacy">Privacy Policy</Link>.</p>
   {error&&<p role="alert">{error}</p>}
   <button className="btn primary" type="submit" disabled={busy}>{busy?"Sending…":"Send request"}</button>
 </form>;
}

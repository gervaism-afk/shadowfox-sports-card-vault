"use client";
import {useState} from "react";
import {topics,type Ticket} from "@/lib/support";
import {adminRequest} from "@/lib/admin-request";

export default function SupportInbox(){
 const [items,set]=useState<Ticket[]|null>(null),[busy,wait]=useState(false),[error,warn]=useState("");
 async function load(id?:string){
   wait(true);warn("");
   try{
     set(await adminRequest("/api/admin/support",id?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})}:{}));
     if(id)window.dispatchEvent(new Event("vault-support-changed"));
   }catch{warn("Could not update the inbox. Try again.");}
   finally{wait(false);}
 }
 return <section className="panel" id="support" style={{scrollMarginTop:100,overflowWrap:"anywhere"}}>
   <h2>Support inbox</h2>
   <p className="helperText">Requests expire after 90 days. Verify ownership separately before discussing account details or changing data. Replies open in your email app.</p>
   <button className="btn ghost" disabled={busy} onClick={()=>void load()}>{busy?"Checking…":items?"Refresh inbox":"Open inbox"}</button>
   {error&&<p role="alert">{error}</p>}
   {items?.length===0&&<p role="status">No open requests.</p>}
   {items?.length===40&&<p>Showing the oldest 40 open requests.</p>}
   {items?.map(t=><details key={t.id} className="softPanel" style={{marginTop:12}}>
     <summary>{topics[t.topic]} · {new Date(t.received).toLocaleString()} · {t.id.slice(0,8)}</summary>
     <p style={{whiteSpace:"pre-wrap"}}>{t.message}</p>
     <p>Unverified address · {t.email}</p>
     <div className="buttonRow">
       <a href={"mailto:"+encodeURIComponent(t.email).replace("%40","@")+"?subject="+encodeURIComponent("Card Vault request "+t.id.slice(0,8))} className="btn ghost">Draft reply</a>
       <button className="btn secondary" disabled={busy} onClick={()=>{if(window.confirm("Mark this request handled and remove it from the open inbox?"))void load(t.id);}}>Mark handled</button>
     </div>
   </details>)}
 </section>;
}

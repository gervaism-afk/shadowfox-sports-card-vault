"use client";
import Link from "next/link";
import {useCallback,useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabase";
import css from "./checklist.module.css";

const tasks=[
 ["add","Add a card","Enter a card you own and check its details after saving.","/manual"],
 ["search","Find a card","Search your collection by player name and open a result.","/collection"],
 ["scan","Scan a card","Photograph the front and back. Compare the player, year and number before saving. Skip saving a duplicate.","/scan"],
 ["tims","Try Tim Horton Collections","Open an album and compare a subset with your binder.","/tim-hortons"],
 ["sync","Check sync","Check the last sync in Sync & Backup Centre. If you have another device, compare your latest card there.","/backup"],
 ["feedback","Share feedback","Send a suggestion or report a real problem. Include what you expected and what happened.","/beta#send-report"]
] as const;
const labels={todo:"To try",done:"Done",blocked:"Blocked"};
type State=keyof typeof labels;
export type Checklist=Partial<Record<string,State>>;
function counts(items:Checklist){
 const done=tasks.filter(([id])=>items[id]==="done").length;
 const blocked=tasks.filter(([id])=>items[id]==="blocked").length;
 return {done,blocked,label:done+" of "+tasks.length+" done"+(blocked?" · "+blocked+" blocked":"")};
}

export function TesterChecklist({items,name}:{items:Checklist;name:string}){
 const {label,done}=counts(items);
 return <details className={css.review}>
   <summary aria-label={name+" checklist, "+label}>Checklist · {label}</summary>
   <progress value={done} max={tasks.length} aria-label={name+" checklist progress"}/>
   {tasks.map(([id,title])=><div className={css.line} key={id}>
     <span>{title}</span><b data-state={items[id]}>{labels[items[id]??"todo"]}</b>
   </div>)}
 </details>;
}

export default function BetaChecklist(){
 const [items,setItems]=useState<Checklist|null>(null);
 const [busy,setBusy]=useState("");
 const [error,setError]=useState("");
 const request=useRef<AbortController>();
 const load=useCallback(async(task?:string,choice?:State,previous?:State)=>{
   if(!supabase || request.current)return;
   const ctrl=new AbortController();
   request.current=ctrl;
   const timer=setTimeout(()=>ctrl.abort(),12000);
   setBusy(task??"loading");
   setError("");
   try{
     const result=await supabase.rpc("beta_checklist",task?{task,choice,previous}:{}).abortSignal(ctrl.signal);
     if(result.error)throw result.error;
     if(request.current===ctrl)setItems(result.data && typeof result.data==="object" && !Array.isArray(result.data)?result.data:null);
   }catch{
     if(request.current===ctrl)setError(task?"Couldn’t confirm this change. Reload the checklist before trying again.":"Couldn’t refresh your checklist.");
   }finally{
     clearTimeout(timer);
     if(request.current===ctrl){request.current=undefined;setBusy("")}
   }
 },[]);
 useEffect(()=>{
   function refresh(){if(!document.hidden && navigator.onLine)void load()}
   refresh();
   document.addEventListener("visibilitychange",refresh);
   window.addEventListener("online",refresh);
   return ()=>{
     document.removeEventListener("visibilitychange",refresh);
     window.removeEventListener("online",refresh);
     request.current?.abort();
     request.current=undefined;
   };
 },[load]);
 if(!items)return null;
 const {done,label,blocked}=counts(items);
 return <details className={css.box}>
   <summary>Beta testing checklist <strong>{label}</strong></summary>
   <progress aria-label="Your testing progress" max={tasks.length} value={done}/>
   <p>Try these in any order. Return here to mark each result. Your selections save to your account and are visible to the administrator.</p>
   {blocked>0&&<p>Blocked by a problem? <a href="/beta?type=bug#send-report">Report a bug</a> so we can investigate.</p>}
   {done===tasks.length&&<p>All six tests complete. Thanks for helping improve Card Vault!</p>}
   <div role="status">{busy?"Saving or checking progress…":error}</div>
   {error&&<button className="btn ghost" onClick={()=>load()}>Reload checklist</button>}
   {tasks.map(([id,title,hint,href])=>{
     const value=items[id]??"todo";
     return <div className={css.task} key={id}>
       <div>{id==="feedback"?<a href={href}>{title} →</a>:<Link href={href}>{title} →</Link>}<small>{hint}</small></div>
       <select aria-label={title+" status"} disabled={!!busy||!!error} data-state={value} value={value}
         onChange={e=>load(id,e.target.value as State,value)}>
         {Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}
       </select>
     </div>;
   })}
 </details>;
}

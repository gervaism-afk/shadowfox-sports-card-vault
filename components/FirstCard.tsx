"use client";
import {getCard} from "@/lib/storage";
import {pendingKeys,savedEvent} from "@/lib/offline-cards";
import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import {dismissWelcome} from "./Welcome";
import type {CardRecord} from "@/lib/types";
import PageShell from "./PageShell";
import styles from "./welcome.module.css";

export function useGuide(owner?:string){
  const [guided,setGuided]=useState(false);
  const [result,setResult]=useState<{player:string;local:boolean;id:string}|null>(null);
  useEffect(()=>{setGuided(new URLSearchParams(window.location.search).get("guide")==="1");},[]);
  useEffect(()=>{
    if(!result?.local||!owner)return;
    let active=true;
    async function check(){
      try{
        if(!navigator.onLine||!result||!owner)return;
        const keys=await pendingKeys(owner);
        if(keys.some(key=>Array.isArray(key)&&key[1]===result.id))return;
        const saved=await getCard(result.id);
        if(active&&saved)setResult({...result,local:false});
      }catch{} // Keep the device-only message until the cloud copy is confirmed.
    }
    function storage(e:StorageEvent){if(e.key==="shadowfox-upload-event")void check();}
    void check();
    window.addEventListener(savedEvent,check);
    window.addEventListener("storage",storage);
    window.addEventListener("online",check);
    return ()=>{active=false;window.removeEventListener(savedEvent,check);window.removeEventListener("storage",storage);window.removeEventListener("online",check);};
  },[owner,result]);
  function finish(card:CardRecord,local=false){
    if(owner)dismissWelcome(owner);
    setResult({player:card.player,local,id:card.id});
    window.scrollTo({top:0});
  }
  return {guided,finish,result,exit:()=>{setGuided(false);window.history.replaceState(window.history.state,"",window.location.pathname);}};
}

export function SavedCard({player,local,id}:{player:string;local:boolean;id:string}){
  return <PageShell heading={<h1>{local?"Saved on this device":"Your card is in the Vault"}</h1>}>
    <section className={styles.guide} role="status">
    <div className="vaultEyebrow">{local?"Offline entry":"Card Vault"}</div>
    <p>{local?<><strong>{player}</strong> is queued for upload. Reconnect with the Vault open and stay signed in until the upload finishes.</>:<><strong>{player}</strong> is saved to your account. Sign in with the same account on your other devices to see it there.</>}</p>
    <div className={styles.actions}>
      {!local&&<Link className="btn primary" href={"/card/"+id}>View saved card</Link>}
      <Link className="btn ghost" href="/collection">View collection</Link>
      <a className="btn ghost" href="/manual">Add another card</a>
    </div>
    <p className={styles.hint}><Link className="vaultTextLink" href="/backup">Check sync and backups</Link></p>
  </section></PageShell>;
}

type Props={card:CardRecord;change:(next:CardRecord)=>void;busy:boolean;status:string;duplicate:CardRecord|null;
  save:(separate?:boolean,addQuantity?:boolean)=>Promise<void>;exit:()=>void};

export default function FirstCard({card,change,busy,status,duplicate,save,exit}:Props){
  const [step,setStep]=useState(0);
  const title=useRef<HTMLHeadingElement>(null);
  const [quantity,setQuantity]=useState(String(card.quantity));
  const [error,setError]=useState("");
  useEffect(()=>{title.current?.focus();},[step]);
  const update=(values:Partial<CardRecord>)=>{setError("");change({...card,...values});};
  function next(){
    if(busy)return;
    if(step===0){
      if(!card.player.trim()){setError("Enter the player’s name to continue.");return;}
      update({player:card.player.trim()});
    }else if(step===1){
      if(!Number.isSafeInteger(Number(quantity))||Number(quantity)<1||Number(quantity)>2147483647){
        setError("Enter a whole quantity of at least 1.");return;
      }
      update({quantity:Number(quantity),year:card.year.trim(),set:card.set.trim(),cardNumber:card.cardNumber.trim()});
    }else{void save(!!duplicate);return;}
    setStep(step+1);
  }
  return <PageShell heading={<h1 ref={title} tabIndex={-1}>{["Who’s on your card?","Identify the card","Check your card"][step]}</h1>}>
    <section className={styles.guide}>
    <ol className={styles.steps} aria-label="Card entry progress">
      {["Player","Details","Review"].map((label,i)=><li key={label} data-reached={i<=step} aria-current={step===i?"step":undefined}>{i+1}. {label}</li>)}
    </ol>
    <form onSubmit={e=>{e.preventDefault();next();}}>
      <fieldset disabled={busy} style={{border:0,margin:0,padding:0,minWidth:0}}>
        {step===0?<><p>Choose the sport and enter the name printed on the front. For a team card, use the team name.</p>
          <label htmlFor="start-sport">Sport</label>
          <select className="input" id="start-sport" value={card.sport} onChange={e=>update({sport:e.target.value as CardRecord["sport"]})}><option>Hockey</option><option>Baseball</option></select>
          <label htmlFor="start-player">Player or team</label>
          <input id="start-player" className="input" autoComplete="off" value={card.player} onChange={e=>update({player:e.target.value})}/>
        </>:step===1?<><p>Look on the back for the card number. You can leave the year, set and number blank and add them later.</p>
          <label htmlFor="start-year">Year or season</label>
          <input className="input" id="start-year" placeholder={card.sport==="Hockey"?"2025-26":"2025"} value={card.year} onChange={e=>update({year:e.target.value})}/>
          <label htmlFor="start-set">Set</label>
          <input className="input" id="start-set" placeholder="Set name" value={card.set} onChange={e=>update({set:e.target.value})}/>
          <label htmlFor="start-number">Card number</label>
          <input className="input" id="start-number" placeholder="e.g. 42 or RC-12" value={card.cardNumber} onChange={e=>update({cardNumber:e.target.value})}/>
          <label htmlFor="start-qty">Quantity</label>
          <input className="input" id="start-qty" inputMode="numeric" value={quantity} onChange={e=>{setQuantity(e.target.value);setError("");}}/>
        </>:<><p>You can add photos, grades and prices after saving.</p>
          <dl>{[["Sport",card.sport],["Player or team",card.player],["Season",card.year],["Set",card.set],["Number",card.cardNumber],["Quantity",card.quantity]].map(([label,value])=>value?<div key={label}><dt>{label}</dt><dd>{value}</dd></div>:null)}</dl>
          {duplicate&&<p role="status">A matching entry has {duplicate.quantity} copies. Increase its quantity or keep a separate entry.</p>}
        </>}
        {(error||status)&&<p role="alert" className="workflowNotice">{error||status}</p>}
        <div className={styles.bar}>
          {step>0?<button type="button" className="btn ghost" onClick={()=>{change(card);setError("");setStep(step-1);}}>Back</button>:<Link className="vaultTextLink" href="/collection">Close</Link>}
          {duplicate&&step===2&&<button type="button" className="btn ghost" onClick={()=>void save(false,true)}>Add to existing quantity</button>}
          <button className="btn primary" type="submit">{busy?"Saving…":step===0?"Continue":step===1?"Review card":duplicate?"Save separately":"Save card"}</button>
        </div>
        <button className={styles.skip} type="button" onClick={()=>{
          if(Number.isSafeInteger(+quantity)&&+quantity>0)update({quantity:+quantity});
          exit();
        }}>Switch to full form</button>
      </fieldset>
    </form>
  </section></PageShell>;
}

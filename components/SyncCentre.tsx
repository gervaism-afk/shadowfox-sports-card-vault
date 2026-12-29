"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {supabase} from "@/lib/supabase";
import {deviceId,validateInventory,type Device,type SyncState} from "@/lib/vault-sync";
import {collectionBackup} from "@/lib/collection-backup";
import {rowToCard} from "@/lib/storage";
import Tracker, {trackerStartupMs} from "./Tracker";
import styles from "./SyncCentre.module.css";

const date=(value:string)=>new Date(value).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
type Point={saved_on:string;saved_at:string};

export default function SyncCentre({uid,preview,busy,refreshCards}:{
  uid:string;preview:(file:File)=>Promise<void>;busy:boolean;refreshCards:()=>Promise<void>
}){
  const [view,setView]=useState<{devices:Device[];points:Point[];revision:string|null;id:string}|null>(null);
  const [error,setError]=useState(""),[note,setNote]=useState(""),[point,setPoint]=useState("");
  const [syncing,setSyncing]=useState(false),[reading,setReading]=useState(false);
  const seq=useRef(0),alive=useRef(true);
  // Restore points are created daily. Keep live device checks independent.
  const pointCache=useRef<{uid:string;until:number;data:Point[]} | null>(null);
  const refresh=useCallback(async()=>{
    if(document.hidden||!navigator.onLine)return;
    const request=++seq.current;
    const cached=pointCache.current;
    try{
      const [devices,points,inventory]=await Promise.all([
        supabase!.from("vault_devices").select("*").eq("user_id",uid).order("last_seen",{ascending:false}),
        cached?.uid===uid && cached.until>Date.now()?{data:cached.data,error:null}:supabase!.from("vault_recovery").select("saved_on,saved_at").eq("user_id",uid).order("saved_on",{ascending:false}).limit(30),
        supabase!.from("tims_inventory").select("revision").eq("user_id",uid).maybeSingle()
      ]);
      if(devices.error||points.error||inventory.error)throw Error();
      if(seq.current!==request)return;
      if(points.data!==cached?.data)pointCache.current={uid,until:Date.now()+300000,data:points.data};
      setView({devices:devices.data,points:points.data,revision:inventory.data?.revision??null,id:deviceId()});
      setError("");
    }catch{if(request===seq.current)setError("Unable to check cloud status. Check your connection and try again.");}
  },[uid]);
  useEffect(()=>{
    alive.current=true;
    void refresh();
    const check=()=>{if(!document.hidden)void refresh();};
    const timer=setInterval(check,20000);
    document.addEventListener("visibilitychange",check);
    window.addEventListener("online",check);
    return ()=>{alive.current=false;seq.current++;clearInterval(timer);window.removeEventListener("online",check);document.removeEventListener("visibilitychange",check);};
  },[refresh]);
  const report=useCallback((state:SyncState|"unreported")=>{
    if(!alive.current)return;
    setSyncing(false);
    setNote(state==="synced"?"Tim Horton Collections synced on this browser.":state==="conflict"?"Open Tim Horton Collections to review conflicting changes.":state==="pending"?"Sync pending. Check your connection.":"Could not confirm device status. Open Tim Horton Collections to check.");
    void refresh();
  },[refresh]);
  useEffect(()=>{
    if(!syncing)return;
    const timer=setTimeout(()=>report("unreported"),2*trackerStartupMs+20000);
    return ()=>clearTimeout(timer);
  },[syncing,report]);
  async function sync(){
    setNote("");setReading(true);
    try{await refreshCards();if(alive.current)setSyncing(true);}
    catch{setNote("Could not refresh the main collection. Check your connection.");}
    finally{setReading(false);}
  }
  const points=view?.points??[];
  const chosen=points.find(p=>p.saved_on===point)??points[0];
  async function review(){
    if(!chosen)return;
    setReading(true);setNote("");
    try{
      const {data,error}=await supabase!.from("vault_recovery").select("cards,tims").eq("user_id",uid).eq("saved_on",chosen.saved_on).single();
      if(error||!data)throw Error();
      const backup={...collectionBackup(data.cards.map(rowToCard)),tims:validateInventory(data.tims),exportedAt:chosen.saved_at};
      if(alive.current)await preview(new File([JSON.stringify(backup)],"Daily backup "+chosen.saved_on+".json",{type:"application/json"}));
    }catch{setNote("This recovery point could not be loaded. Refresh and try again.");}
    finally{setReading(false);}
  }
  const disabled=busy||reading||syncing;
  const newest=points[0];
  return <div className={styles.centre}>
    <section className="panel">
      <div className={styles.heading}><h2>Connected devices</h2>
        <button type="button" className="btn primary" disabled={disabled} onClick={sync}>{syncing?"Syncing…":"Sync Now"}</button>
      </div>
      <p className="helperText">Sync Now refreshes your Vault cards and syncs this browser’s <Link href="/tim-hortons">Tim Horton Collections</Link>. Open that page on each device to register it.</p>
      {syncing&&<div hidden><Tracker account={uid} report={report}/></div>}
      {error?<p role="alert">{error} <button className="btn ghost" onClick={refresh}>Retry</button></p>:!view?<p>Checking devices…</p>:!view.devices.length?<p>No browser has reported a sync yet.</p>:
      <ul className={styles.devices}>{view.devices.map(d=>{
        const current=d.device_id===view.id;
        const status=d.state==="conflict"?"Review changes":d.state==="pending"?"Sync pending":d.revision!==view.revision?"Update available":Date.now()-Date.parse(d.last_seen)>120000?"Last seen": "Synced";
        return <li key={d.device_id}><div><strong>{d.label}</strong> {current&&<small> · This browser</small>}
          <small className={styles.time}>{d.last_sync?"Last sync "+date(d.last_sync):"No confirmed sync"}</small></div>
          <span className={styles.badge} data-ok={status==="Synced"}>{status}</span></li>;
      })}</ul>}
      <p className="helperText">Status tracks Tim Horton Collections. Synced means this browser confirmed the latest version within two minutes. Each browser appears separately.</p>
      {note&&<p role="status">{note}</p>}
    </section>
    <section className="panel">
      <div className={styles.heading}><h2>Daily recovery</h2>
        <span className={styles.badge} data-ok={!!newest&&!error&&Date.now()-Date.parse(newest.saved_at)<=36*3600000}>{error?"Unavailable":!view?"Checking…":!newest?"No backup yet":Date.now()-Date.parse(newest.saved_at)>36*3600000?"Check backup":"Backed up"}</span></div>
      <p className="helperText">Saved daily for 30 days, even when your devices are off. Includes main card details, Tim Horton quantities and hidden settings. Use the download below for photos and organizer data.</p>
      {chosen&&<div className={styles.actions}><select aria-label="Recovery point" className="input" value={chosen.saved_on} onChange={e=>setPoint(e.target.value)}>
        {points.map(p=><option value={p.saved_on} key={p.saved_on}>{date(p.saved_at)}</option>)}</select>
        <button className="btn secondary" disabled={disabled} onClick={review}>Review restore</button></div>}
      <p className="helperText">Review missing cards before adding them. Existing quantities stay unchanged.</p>
    </section>
  </div>;
}

"use client";
import {notifyFailure} from "@/lib/report-error";
import {useEffect,useState,useCallback} from "react";
import {usePathname} from "next/navigation";
import {pendingKeys,queueEvent,savedEvent,flushCards,disconnected,QueueStorageError} from "@/lib/offline-cards";
import Tracker from "./Tracker";

export default function OfflineCards({owner}:{owner:string}){
  const path=usePathname();
  const [online,setOnline]=useState(true);
  const [count,setCount]=useState(0);
  const [notice,setNotice]=useState("");
  const [storageIssue,setStorageIssue]=useState(false);
  const [busy,setBusy]=useState(false);
  const [tims,setTims]=useState(false);
  const [syncTracker,setSyncTracker]=useState(false);
  const done=useCallback(()=>setSyncTracker(false),[]);
  useEffect(()=>{
    let disposed=false,running=false,rerun=false,timeout:number|undefined;
    const trackerKey="vault-tims-pending-"+owner;
    function network(){
      setOnline(navigator.onLine);
      try{setTims(!!localStorage.getItem(trackerKey));}catch{}
    }
    async function check(){
      network();
      if(running){rerun=true;return;}
      running=true;
      try{
        const keys=await pendingKeys(owner);
        if(disposed)return;
        setStorageIssue(false);
        setCount(keys.length);
        if(!keys.length||!navigator.onLine)return;
        clearTimeout(timeout);setBusy(true);setNotice("");
        await flushCards(owner);
        const remaining=await pendingKeys(owner);
        if(!disposed){
          setCount(remaining.length);
          if(remaining.length)setNotice("Some entries are still waiting. Check your connection and sign-in.");
        }
      }catch(e){
        if(disposed)return;
        clearTimeout(timeout);
        if(e instanceof QueueStorageError){
          setStorageIssue(true);
          setNotice("");
          if(!document.hidden)void notifyFailure("queue");
        }else if(!disconnected(e)){
          void notifyFailure("upload");
          setNotice("Upload paused. Check your sign-in and retry. Keep this browser’s site data.");
        }else setNotice("Connection interrupted. Upload will retry automatically.");
      }finally{
        running=false;
        if(!disposed){setBusy(false);if(rerun){rerun=false;void check();}}
      }
    }
    function success(event:Event){
      if((event as CustomEvent).detail!==owner)return;
      setNotice("Offline cards synced.");
      clearTimeout(timeout);timeout=window.setTimeout(()=>setNotice(""),5500);
    }
    function storage(e:StorageEvent){
      if(e.key===trackerKey)network();
      if(e.key==="shadowfox-upload-event")void check();
    }
    function retry(){
      void check();
      try{if(navigator.onLine&&path!=="/tim-hortons"&&localStorage.getItem(trackerKey)==="pending")setSyncTracker(true);}catch{}
    }
    function resume(){if(!document.hidden)retry();}
    retry();
    const timer=setInterval(resume,30000);
    window.addEventListener("online",retry);
    window.addEventListener("offline",network);
    window.addEventListener("storage",storage);
    window.addEventListener("vault-tims-state",network);
    document.addEventListener("visibilitychange",resume);
    window.addEventListener(queueEvent,check);
    window.addEventListener(savedEvent,success);
    return ()=>{
      disposed=true;clearInterval(timer);clearTimeout(timeout);
      window.removeEventListener("online",retry);
      window.removeEventListener("offline",network);
      window.removeEventListener("storage",storage);
      window.removeEventListener("vault-tims-state",network);
      document.removeEventListener("visibilitychange",resume);
      window.removeEventListener(queueEvent,check);
      window.removeEventListener(savedEvent,success);
    };
  },[owner,path]);
  useEffect(()=>{
    if(!syncTracker)return;
    const timer=setTimeout(done,25000);
    return ()=>clearTimeout(timer);
  },[syncTracker,done]);
  if(storageIssue)return <aside className="offlineCards" aria-live="polite">
    <div><strong>Offline storage unavailable</strong>
      <p>Card Vault couldn’t check saved entries on this device. Allow site storage and retry. Don’t clear site data or close unsaved forms.</p>
    </div>
    <button className="btn secondary" disabled={busy} onClick={()=>window.dispatchEvent(new Event(queueEvent))}>Retry storage check</button>
  </aside>;
  if(online&&!count&&!notice&&!tims&&!syncTracker)return null;
  return <>
    <aside className="offlineCards" aria-live="polite">
      <div><strong>{!online?"Offline":busy?"Uploading cards…":count?"Waiting to upload":tims?"Tim Horton sync pending":notice}</strong>
        {count>0&&<span> · {count} {count===1?"entry":"entries"} saved on this device</span>}
        {!online&&<p>New cards are saved separately on this device and upload when you reconnect. Keep this browser’s site data.</p>}
        {notice&&(!online||count>0||tims)&&<p>{notice}</p>}
      </div>
      {!online&&path!=="/manual"&&<a href="/manual">Add a card</a>}
      {(tims||!online)&&path!=="/tim-hortons"&&<a href="/tim-hortons">Tim Horton Collections</a>}
      {online&&count>0&&<button className="btn secondary" disabled={busy} onClick={()=>window.dispatchEvent(new Event(queueEvent))}>Retry upload</button>}
    </aside>
    {syncTracker&&online&&path!=="/tim-hortons"&&<div hidden><Tracker account={owner} report={done}/></div>}
  </>;
}

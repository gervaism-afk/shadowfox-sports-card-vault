"use client";

import {useEffect, useRef, useState} from "react";
import {useRouter} from "next/navigation";
import {supabase} from "@/lib/supabase";
import styles from "./welcome.module.css";

export default function BetaWelcome(){
  const dialog=useRef<HTMLDialogElement>(null);
  const router=useRouter();
  const [visible,show]=useState(false);
  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    let active=true;
    async function check(){
      if(!supabase || !navigator.onLine)return;
      try{
        const {data,error}=await supabase.rpc("beta_welcome",{dismiss:false});
        if(active && !error && data===true)show(true);
      }catch{/* A failed check must never block the vault. */}
    }
    void check();
    window.addEventListener("online",check);
    return ()=>{active=false;window.removeEventListener("online",check)};
  },[]);

  useEffect(()=>{
    const el=dialog.current;
    if(visible && el){
      el.showModal();
      let frame=0, recorded=false;
      function record(){
        cancelAnimationFrame(frame);
        if(recorded || document.hidden)return;
        frame=requestAnimationFrame(async ()=>{
          if(!supabase || document.hidden || !el?.open || !navigator.onLine || recorded)return;
          recorded=true;
          try{
            const {error}=await supabase.rpc("beta_welcome_seen");
            if(error)recorded=false;
          }catch{recorded=false}
        });
      }
      document.addEventListener("visibilitychange",record);
      window.addEventListener("online",record);
      record();
      return ()=>{
        cancelAnimationFrame(frame);
        document.removeEventListener("visibilitychange",record);
        window.removeEventListener("online",record);
        el.close();
      };
    }
  },[visible]);

  async function finish(path?:string){
    if(busy)return;
    setBusy(true);
    try{
      await supabase?.rpc("beta_welcome",{dismiss:true}).abortSignal(AbortSignal.timeout(4000));
    }catch{/* If offline, leave it pending for the next visit. */}
    if(!dialog.current)return;
    show(false);
    setBusy(false);
    if(path)router.push(path);
  }

  if(!visible)return null;
  return <dialog ref={dialog} className={styles.betaNotice} aria-labelledby="beta-title"
    onCancel={e=>{e.preventDefault();void finish()}}>
    <div className="vaultEyebrow">ShadowFox Card Vault</div>
    <h2 id="beta-title">Welcome to the private beta!</h2>
    <p>You’re one of our first testers. Thanks for helping shape Card Vault. Open your testing checklist on Overview to see what to try and mark your progress.</p>
    <p>Open the <strong>account menu</strong> and choose <strong>Feedback &amp; bugs</strong> anytime.</p>
    <p><strong>Have an idea?</strong> Choose “Feedback or suggestion” and tell us what would make collecting easier.</p>
    <p><strong>Found a bug?</strong> Choose “Bug report” and tell us what you did, what you expected and what happened.</p>
    <div className={styles.actions}>
      <button disabled={busy} className="btn primary" onClick={()=>finish()}>Got it</button>
      <button disabled={busy} className="btn ghost" onClick={()=>finish("/beta")}>Give feedback</button>
      <button disabled={busy} className="btn ghost" onClick={()=>finish("/beta?type=bug")}>Report a bug</button>
    </div>
  </dialog>;
}

"use client";
import Link from "next/link";
import {useEffect,useState,type ReactNode} from "react";
import {useAuth} from "./AuthProvider";
import VaultIcon from "./VaultIcon";
import {pendingKeys} from "@/lib/offline-cards";
import styles from "./welcome.module.css";

export function dismissWelcome(owner:string){
  try{localStorage.setItem("vault-welcome-v1:"+owner,"done");}catch{}
}
export default function Welcome({children,disabled}:{children:ReactNode;disabled?:boolean}){
  const {user}=useAuth();
  const [show,setShow]=useState(false);
  useEffect(()=>{
    if(!user||disabled)return;
    let active=true;
    try{if(localStorage.getItem("vault-welcome-v1:"+user.id))return;}catch{}
    pendingKeys(user.id).catch(()=>[]).then(keys=>{if(active&&!keys.length)setShow(true);});
    return ()=>{active=false;};
  },[user?.id,disabled]);
  if(disabled||!user||!show)return <>{children}</>;
  return <section className={styles.welcome} aria-labelledby="welcome-title">
    <div className={styles.art} aria-hidden="true"><div><VaultIcon name="stack" size={38}/></div></div>
    <div className="vaultEyebrow">Welcome to Card Vault</div>
    <h2 id="welcome-title">Add your first card</h2>
    <p>Pick a hockey or baseball card. Start with the player’s name and fill in the rest whenever you like.</p>
    <div className={styles.actions}>
      <Link className="btn primary" href="/manual?guide=1"><VaultIcon name="plus" size={17}/>Guide me through it</Link>
      <Link className="btn ghost" href="/scan?guide=1"><VaultIcon name="scan" size={17}/>Scan your first card</Link>
    </div>
    <p className={styles.hint}>Tracking a Tim Hortons album? <Link className="vaultTextLink" href="/tim-hortons">Open Tim Horton Collections</Link></p>
    <button type="button" className={styles.skip} onClick={()=>{dismissWelcome(user.id);setShow(false);}}>Skip welcome on this device</button>
  </section>;
}

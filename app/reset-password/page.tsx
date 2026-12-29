"use client";
import { newPasswordProblem } from "@/lib/password-check";
import {useEffect,useRef,useState} from "react";
import {createClient,type SupabaseClient} from "@supabase/supabase-js";
import PasswordInput from "@/components/PasswordInput";
import {supabase,isSupabaseConfigured} from "@/lib/supabase";

type Step="checking"|"confirm"|"password"|"expired"|"done"|"unavailable";
export default function ResetPasswordPage(){
  const [step,setStep]=useState<Step>("checking");
  const [password,setPassword]=useState("");
  const [confirm,setConfirm]=useState("");
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  const [email,setEmail]=useState("");
  const link=useRef<URLSearchParams|null>(null);
  const client=useRef<SupabaseClient|null>(null);
  const account=useRef("");
  const expires=useRef(0);

  useEffect(()=>{
    if(link.current)return;
    const params=new URLSearchParams(window.location.hash.slice(1));
    link.current=params;
    window.history.replaceState(window.history.state,"","/reset-password");
    if(!isSupabaseConfigured())return setStep("unavailable");
    const token=params.get("recovery");
    const legacy=params.get("type")==="recovery"&&params.get("access_token")&&params.get("refresh_token");
    setStep(!params.has("error")&&((token&&/^[A-Za-z0-9_-]{32,256}$/.test(token))||legacy)?"confirm":"expired");
  },[]);

  function expire(){
    client.current=null;link.current=null;setPassword("");setConfirm("");setStatus("");setEmail("");setStep("expired");
  }
  useEffect(()=>{
    if(step!=="password"||busy)return;
    const timer=window.setTimeout(expire,Math.max(0,expires.current-Date.now()));
    return ()=>window.clearTimeout(timer);
  },[step,busy]);
  async function verify(){
    const params=link.current;
    if(!params||busy)return;
    setBusy(true);setStatus("");
    try{
      // Isolate the reset from all remembered sessions, including other accounts on shared devices.
      const temp=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{
        auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:"vault-recovery-only"}
      });
      const token=params.get("recovery");
      const result=token?await temp.auth.verifyOtp({type:"recovery",token_hash:token}):
        await temp.auth.setSession({access_token:params.get("access_token")!,refresh_token:params.get("refresh_token")!});
      if(result.error&&(!result.error.status||result.error.status>=500||result.error.status===429))throw Error();
      const session=result.data.session;
      if(result.error||!session?.user.email||!session.expires_at)return expire();
      client.current=temp;link.current=null;
      account.current=session.user.id;
      expires.current=Math.min(session.expires_at*1000,Date.now()+15*60000);
      setEmail(session.user.email);setStep("password");
    }catch{setStatus("Couldn’t verify this link. Check your connection and try again.");}
    finally{setBusy(false);}
  }
  async function save(){
    const temp=client.current;
    if(!temp||busy)return;
    if(Date.now()>=expires.current)return expire();
    if(password.length<12)return setStatus("Use at least 12 characters.");
    if(password!==confirm)return setStatus("Passwords do not match.");
    setBusy(true);setStatus("");
    try{
      setStatus("Checking password for leaks…");
      const problem=await newPasswordProblem(password);
      if(client.current!==temp||Date.now()>=expires.current)return expire();
      if(problem)return setStatus(problem);
      const {data,error}=await temp.auth.updateUser({password});
      if(error?.status===401||error?.status===403||error?.code==="session_not_found")return expire();
      if(error?.code==="same_password")return setStatus("Choose a different password from your current one.");
      if(error?.code==="weak_password")return setStatus("Please choose a stronger password.");
      if(error||data.user?.id!==account.current)throw Error();
      setPassword("");setConfirm("");setStep("done");client.current=null;
      await temp.auth.signOut({scope:"global"}).catch(()=>{});
      if(supabase&&(await supabase.auth.getSession()).data.session?.user.id===account.current)
        await supabase.auth.signOut({scope:"local"});
    }catch{
      if(client.current)setStatus("Couldn’t confirm the change. Check your connection or try signing in with the new password.");
    }finally{setBusy(false);}
  }
  return <main className="container vaultContent">
    <section className="panel" style={{maxWidth:480,margin:"48px auto",overflowWrap:"anywhere"}}>
      <div className="vaultEyebrow">ShadowFox Card Vault</div>
      <h1 className="pageTitle">{step==="done"?"Password updated":"Reset password"}</h1>
      {step==="checking"&&<p>Checking your link…</p>}
      {step==="confirm"&&<><p>Continue to verify your one-time link. Finish in this tab without refreshing.</p>
        <button className="btn primary" disabled={busy} onClick={verify}>{busy?"Verifying…":"Continue"}</button></>}
      {step==="expired"&&<><p>This link is missing, expired or already used. Request a new link and open the newest email.</p>
        <a className="btn primary" href="/login?reset=1">Request a new link</a></>}
      {step==="unavailable"&&<p>Recovery is unavailable. Try again later or visit the Help Centre.</p>}
      {step==="password"&&<form className="authForm" onSubmit={e=>{e.preventDefault();void save();}}>
        <p>Choose a new password for <strong>{email}</strong>. Sign in again on your devices after saving.</p>
        <label className="label" htmlFor="new-password">New password</label>
        <PasswordInput id="new-password" className="input" minLength={12} autoComplete="new-password" required value={password} onChange={e=>setPassword(e.target.value)}/>
        <small>Use at least 12 characters.</small>
        <label className="label" htmlFor="confirm-password">Confirm new password</label>
        <PasswordInput id="confirm-password" className="input" minLength={12} autoComplete="new-password" required value={confirm} onChange={e=>setConfirm(e.target.value)}/>
        <button type="submit" className="btn primary" disabled={busy}>{busy?"Updating…":"Update password"}</button>
      </form>}
      {step==="done"&&<><p>Use your new password to sign in. If another account is open, sign out of it first.</p>
        <a className="btn primary" href="/login">Sign in</a></>}
      {status&&<p role="status">{status}</p>}
      <p><a className="vaultTextLink" href="/help">Help Centre</a></p>
    </section>
  </main>;
}

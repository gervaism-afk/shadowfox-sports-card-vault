"use client";
import { newPasswordProblem } from "@/lib/password-check";
import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import AuthGate from "@/components/AuthGate";
import PageShell from "@/components/PageShell";
import CardDisplaySettings from "@/components/CardDisplaySettings";
import PasswordInput from "@/components/PasswordInput";
import { supabase } from "@/lib/supabase";

import { currentSessionRemembered, rememberCurrentSession } from "@/lib/session-storage";

function DeviceSignIn() {
  const [remember, setRemember] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    function read() {
      try { setRemember(currentSessionRemembered()); }
      catch { setMessage("Browser storage is unavailable."); }
    }
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, []);
  function change(enabled: boolean) {
    try {
      rememberCurrentSession(enabled);
      setRemember(enabled);
      setMessage(enabled ? "Sign-in saved in this browser." : "Sign-in limited to this tab.");
    } catch {
      setMessage("Couldn’t save your choice. Check browser storage and try again.");
    }
  }
  return <section className="panel">
    <h2>Sign-in on this device</h2>
    <label className="checkRow"><input type="checkbox" disabled={remember === null} checked={remember === true}
      onChange={event => change(event.target.checked)} />Stay signed in on this device</label>
    <p className="helperText">Keep your Vault open between visits in this browser. Turn this off on shared devices.</p>
    {message && <p role="status">{message}</p>}
  </section>;
}

export default function AccountPage() {
  const { user, signOut } = useAuth();
  const id = useId();
  const [savedName, setSavedName] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  useEffect(() => {
    let active = true;
    if (!user || !supabase) return;
    setLoading(true);
    supabase.from("profiles").select("username").eq("id", user.id).single().then(({ data, error }) => {
      if (!active) return;
      if (error) setStatus("Could not load your profile. Refresh to try again.");
      else { setName(data.username || ""); setSavedName(data.username || ""); }
      setLoading(false);
    });
    return () => { active = false; };
  }, [user?.id]);

  async function saveName() {
    if (!user || !supabase || busy) return;
    setBusy(true); setStatus("");
    try {
      const username = name.trim();
      if (!username || username.length > 80) throw new Error("Enter a name of 1–80 characters.");
      const { data, error } = await supabase.from("profiles").update({ username }).eq("id", user.id).select("username").single();
      if (error) throw error;
      setName(data.username); setSavedName(data.username); setStatus("Name saved.");
    } catch (e: any) { setStatus(e.message || "Could not save your name."); }
    finally { setBusy(false); }
  }
  async function changePassword() {
    if (!user?.email || !supabase || busy) return;
    setBusy(true); setStatus("");
    try {
      if (password.length < 12) throw new Error("Use at least 12 characters.");
      if (password !== confirm) throw new Error("New passwords do not match.");
      const verified = await supabase.auth.signInWithPassword({ email: user.email, password: current });
      if (verified.error) throw new Error("Your current password is incorrect. Use Forgot Password if you need a reset.");
      setStatus("Checking password for leaks…");
      const problem = await newPasswordProblem(password);
      if (problem) return setStatus(problem);
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setCurrent(""); setPassword(""); setConfirm(""); setStatus("Password updated.");
    } catch (e: any) { setStatus(e.message || "Could not update your password."); }
    finally { setBusy(false); }
  }
  async function signOutEverywhere() {
    if (!supabase || busy) return;
    setBusy(true); setStatus("");
    try {
      await signOut("global");
    } catch {
      setStatus("Could not sign out on all devices. Please try again.");
      setBusy(false);
    }
  }
  return <AuthGate><PageShell title="Account settings" savedName={savedName}><div className="accountSettings">
    <section className="panel"><h2>Getting started</h2><p className="helperText">Add a card step by step, or use photos to identify one.</p><div className="buttonRow"><Link className="btn secondary" href="/manual?guide=1">Guided card entry</Link><Link className="btn ghost" href="/scan?guide=1">Scan with tips</Link></div></section>
    <section className="panel"><h2>Sync &amp; Backup Centre</h2><p className="helperText">Check your devices, download a copy or recover missing cards.</p><Link className="btn secondary" href="/backup">Open Sync &amp; Backup Centre</Link></section>
    <DeviceSignIn/>
    <CardDisplaySettings/>
    <section className="panel"><h2>Your profile</h2><p className="helperText">Your email: {user?.email}</p>
      <form className="authForm" onSubmit={e => { e.preventDefault(); void saveName(); }}>
        <label className="label" htmlFor={`${id}-name`}>Display name</label>
        <input className="input" id={`${id}-name`} autoComplete="nickname" required maxLength={80} value={name} disabled={loading || busy} onChange={e => setName(e.target.value)} />
        <button className="btn primary" disabled={loading || busy}>Save name</button>
      </form>
    </section>
    <section className="panel"><h2>Change password</h2><form className="authForm" onSubmit={e => { e.preventDefault(); void changePassword(); }}>
      <label className="label" htmlFor={`${id}-current`}>Current password</label><PasswordInput className="input" id={`${id}-current`} autoComplete="current-password" required value={current} onChange={e => setCurrent(e.target.value)} />
      <label className="label" htmlFor={`${id}-new`}>New password</label><PasswordInput className="input" id={`${id}-new`} autoComplete="new-password" required minLength={12} value={password} onChange={e => setPassword(e.target.value)} />
          <small>Use at least 12 characters.</small>
      <label className="label" htmlFor={`${id}-confirm`}>Confirm new password</label><PasswordInput className="input" id={`${id}-confirm`} autoComplete="new-password" required minLength={12} value={confirm} onChange={e => setConfirm(e.target.value)} />
      <button className="btn primary" disabled={busy}>Update password</button>
    </form></section>
    <section className="panel"><h2>Your data and security</h2><p className="helperText">Export your cards from the collection page. Sign out everywhere if you used a shared or lost device. Existing access tokens can remain valid until they expire.</p><div className="buttonRow"><Link className="btn ghost" href="/collection">Collection &amp; export</Link><button className="btn ghost" disabled={busy} onClick={() => void signOutEverywhere()}>Sign out on all devices</button></div></section>
    {status ? <p className="workflowNotice" role="status">{status}</p> : null}
  </div></PageShell></AuthGate>;
}

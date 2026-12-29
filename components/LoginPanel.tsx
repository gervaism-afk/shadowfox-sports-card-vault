"use client";
import { newPasswordProblem } from "@/lib/password-check";

import { useEffect, useId, useState } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";

import PasswordInput from "./PasswordInput";
import { remembersSession, setRememberSession } from "@/lib/session-storage";

export default function LoginPanel({resetOnly=false}:{resetOnly?:boolean}={}) {
  const id = useId();
  const [mode, setMode] = useState<"login" | "signup" | "forgot">(resetOnly?"forgot":"login");
  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const [gate, setGate] = useState("loading");
  const [code, setCode] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    function openInvitation() {
      if (window.location.pathname !== "/login") return;
      // Only handle our own fragment. Leave Auth recovery and confirmation links alone.
      const match = /^#invite=([0-9a-f]{32})$/i.exec(window.location.hash);
      if (!match) return;
      setCode(match[1]);
      setRetry(n => n + 1);
      setStatus("");
      setMode("signup");
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
    openInvitation();
    window.addEventListener("hashchange", openInvitation);
    return () => window.removeEventListener("hashchange", openInvitation);
  }, []);

  useEffect(() => {
    if (mode !== "signup") return;
    let current = true;
    setGate("loading");
    void (async () => {
      const result = await supabase?.rpc("beta_registration");
      if (current) setGate(result?.data?.mode || "error");
    })().catch(() => { if (current) setGate("error"); });
    return () => { current = false; };
  }, [mode, retry]);

  const [remember, setRemember] = useState(true);
  useEffect(() => { setRemember(remembersSession()); }, []);

  async function handleLogin() {
    if (!supabase || !isSupabaseConfigured()) return setStatus("Supabase is not configured.");
    try {
      setBusy(true);
      setStatus("Signing in…");
      setRememberSession(remember);
      const loginEmail = identifier.trim();
      const { error } = await supabase.auth.signInWithPassword({ email: loginEmail, password });
      if (error) throw error;
      setStatus("Signed in.");
    } catch (e: any) {
      setStatus(e.message || "Login failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignup() {
    if (!supabase || !isSupabaseConfigured()) return setStatus("Supabase is not configured.");
    try {
      setBusy(true);
      setStatus("Checking registration…");
      const { data: check, error: checkError } = await supabase.rpc("beta_registration", { invitation: code.trim() });
      if (checkError || !check?.mode) throw new Error("Registration unavailable. Try again shortly.");
      setGate(check.mode);
      if (check.mode === "closed") throw new Error("Registration is paused.");
      if (!check.valid) throw new Error("Enter an unused invitation code that has not expired.");
      const name = username.trim();
      if (!name) throw new Error("Username is required.");
      if (!email.trim()) throw new Error("Email is required.");
      setStatus("Checking password for leaks…");
      const problem = await newPasswordProblem(password);
      if (problem) return setStatus(problem);
      setStatus("Creating account…");

      setRememberSession(remember);
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { username: name, ...(check.mode === "invite" ? { beta_code: code.trim() } : {}) } },
      });
      if (error) throw error;

      setStatus(data.session ? "Account created. Opening your vault…" : "Account created. Check your email to confirm, then log in.");
      setCode("");
      setMode("login");
      setIdentifier(email.trim());
      setPassword("");
    } catch (e: any) {
      setStatus(e.message || "Sign up failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotPassword() {
    if (!supabase || !isSupabaseConfigured()) return setStatus("Supabase is not configured.");
    try {
      setBusy(true);
      setStatus("Sending reset link…");
      const targetEmail = email.trim();
      if (!targetEmail) throw new Error("Enter your email address first.");
      const response=await fetch("/api/recovery",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:targetEmail})});
      if(response.status===429)return setStatus("Too many requests. Wait before trying again and check your inbox for the latest link.");
      if(response.status===400)return setStatus("Check your email address.");
      if(!response.ok)throw Error();
      setStatus("If this email belongs to a Card Vault account, look for a reset link in your inbox or spam folder. Use the newest email.");
    } catch {
      setStatus("We couldn’t request a reset. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="authCard premiumLogin">
      <div className="authLoginBadge">Your private vault</div>
      {resetOnly?<h1>Forgot password</h1>:<div className="authTabs">
        <button type="button" aria-pressed={mode === "login"} className={mode === "login" ? "authTab active" : "authTab"} onClick={() => setMode("login")}>Log In</button>
        <button type="button" aria-pressed={mode === "signup"} className={mode === "signup" ? "authTab active" : "authTab"} onClick={() => { setStatus(""); setMode("signup"); }}>Create Account</button>
        <button type="button" aria-pressed={mode === "forgot"} className={mode === "forgot" ? "authTab active" : "authTab"} onClick={() => {setStatus("");setEmail(identifier.trim());setPassword("");setMode("forgot");}}>Forgot Password</button>
      </div>}

      {mode === "login" ? (
        <form className="authForm" onSubmit={(event) => { event.preventDefault(); void handleLogin(); }}>
          <label className="label" htmlFor={`${id}-email`}>Email</label>
          <input id={`${id}-email`} className="input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} type="email" autoComplete="email" required placeholder="you@example.com" />
          <label className="label" htmlFor={`${id}-password`}>Password</label>
          <PasswordInput id={`${id}-password`} className="input" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" />
          <label className="checkRow"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /><span>Remember me on this device</span></label>
          <p className="helperText">Leave unchecked to keep your login in this tab only.</p>
          <button type="submit" className="btn primary" disabled={busy}>Log In</button>
        </form>
      ) : mode === "signup" && !["open","invite"].includes(gate) ? (
        <div role="status">
          {gate === "loading" ? "Checking registration…" : gate === "closed" ?
            <p>Registration is paused. Existing collectors can still log in.</p> :
            <p>Registration is unavailable right now.</p>}
          {gate !== "loading" && <button className="btn secondary" onClick={() => setRetry(n => n+1)}>Check again</button>}
        </div>
      ) : mode === "signup" ? (
        <form className="authForm" onSubmit={(event) => { event.preventDefault(); void handleSignup(); }}>
          {gate === "invite" && <>
            <label className="label" htmlFor={id+"-code"}>Invitation code</label>
            <input id={id+"-code"} className="input" required autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={64} value={code} onChange={e=>setCode(e.target.value)} />
          </>}
          <label className="label" htmlFor={id+"-username"}>Username</label>
          <input id={`${id}-username`} className="input" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Choose a username" />
          <label className="label" htmlFor={`${id}-email`}>Email</label>
          <input id={`${id}-email`} className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <label className="label" htmlFor={`${id}-password`}>Password</label>
          <PasswordInput id={`${id}-password`} className="input" autoComplete="new-password" required minLength={12} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 12 characters" />
          <small>Use at least 12 characters.</small>
          <label className="checkRow"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /><span>Remember me on this device</span></label>
          <p className="helperText">By creating an account, you agree to the <a className="vaultTextLink" href="/terms" target="_blank" rel="noopener">Terms of Service</a>. Read our <a className="vaultTextLink" href="/privacy" target="_blank" rel="noopener">Privacy Policy</a> for how we use your information.</p>
          <button type="submit" className="btn primary" disabled={busy}>Create Account</button>
        </form>
      ) : (
        <form className="authForm" onSubmit={(event) => { event.preventDefault(); void handleForgotPassword(); }}>
          <label className="label" htmlFor={`${id}-email`}>Email</label>
          <input id={`${id}-email`} className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your account email" />
          <button type="submit" className="btn primary" disabled={busy}>Send Reset Link</button>
        </form>
      )}

      {status ? <div className="helperText" role="status" style={{ marginTop: 12 }}>{status}</div> : null}
      {resetOnly&&<p><a href="/login">Return to sign in</a></p>}
    </section>
  );
}

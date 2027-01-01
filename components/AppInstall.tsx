"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import css from "./install.module.css";

type Prompt = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
const Install = createContext<{ installed: boolean; request?: () => Promise<void>; notice?: string }>({ installed: false });

export default function AppInstall({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [prompt, setPrompt] = useState<Prompt>();
  const [installed, setInstalled] = useState(false);
  const [notice, setNotice] = useState("");
  const [launch, setLaunch] = useState(true);

  useEffect(() => {
    const mode = window.matchMedia("(display-mode: standalone), (display-mode: fullscreen), (display-mode: window-controls-overlay)");
    const ios = (navigator as Navigator & { standalone?: boolean }).standalone;
    const detect = () => setInstalled(mode.matches || !!ios);
    detect();
    const timer = window.setTimeout(() => setLaunch(false), 1200);
    function ready(event: Event) {
      event.preventDefault();
      setPrompt(event as Prompt);
      setNotice("");
    }
    function done() {
      setPrompt(undefined);
      setInstalled(true);
    }
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    mode.addEventListener?.("change", detect);
    return () => {
      clearTimeout(timer);
      mode.removeEventListener?.("change", detect);
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  const register = path !== "/" && path !== "/shop";
  useEffect(() => {
    if (!register || process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const build = document.querySelector<HTMLScriptElement>('script[src*="/_next/static/chunks/webpack-"]')?.src.split("/").pop() || "1";
    void navigator.serviceWorker.register("/vault-offline.js?build=" + encodeURIComponent(build)).catch(() => {});
  }, [register]);

  async function request() {
    if (!prompt) return;
    setPrompt(undefined);
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      setNotice(outcome === "accepted" ? "Installation requested. Look for Card Vault in your apps." : "Installation cancelled. Use the steps below to try again.");
    } catch {
      setNotice("The install window couldn't open. Follow the steps below.");
    }
  }

  return <Install.Provider value={{ installed, request: prompt ? request : undefined, notice }}>
    {launch && <div className={css.splash} aria-hidden="true">
      <img src="/icons/shadowfox-192.png" width="128" height="128" alt="" />
      <span>ShadowFox</span><strong>Card Vault</strong>
    </div>}
    {children}
  </Install.Provider>;
}

export function InstallAction() {
  const { installed, request, notice } = useContext(Install);
  return <div className={css.panel}>
    <a href="/" aria-label="ShadowFox home"><img src="/icons/shadowfox-192.png" width="80" height="80" alt="" /></a>
    <div role="status">
      {installed ? <strong>Card Vault is installed on this device.</strong> :
        request ? <button className="btn primary" onClick={request}>Install Card Vault</button> :
        notice || "Choose your device below. If you see Open in app in your browser, you can use it to launch Card Vault."}
    </div>
  </div>;
}

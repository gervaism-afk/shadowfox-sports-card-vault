"use client";

import Alerts from "@/components/admin/Alerts";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import VaultIcon from "@/components/VaultIcon";
import { getMyRole } from "@/lib/admin";

const navigation = [
  { href: "/vault", label: "Home", icon: "home" },
  { href: "/collection", label: "Collection", icon: "grid" },
  { href: "/scan", label: "Scan", icon: "scan" },
  { href: "/tim-hortons", label: "Tim Horton", icon: "cup" },
  { href: "/analytics", label: "Insights", icon: "chart" },
];

export function isVaultRouteActive(pathname: string, href: string) {
  if (href === "/vault" || href === "/") return pathname === "/" || pathname === "/vault";
  if (href === "/collection") return pathname === "/collection" || pathname.startsWith("/card/");
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function AppHeader() {
  const pathname = usePathname();
  const { user, loading, signOut } = useAuth();
  const [adminUserId, setAdminUserId] = useState<string | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setAdminUserId(null);
    if (user) {
      getMyRole().then((role) => {
        if (!cancelled) setAdminUserId(role === "admin" ? user.id : null);
      }).catch(() => {
        if (!cancelled) setAdminUserId(null);
      });
    }
    return () => { cancelled = true; };
  }, [user?.id]);

  useEffect(() => { setAccountOpen(false); }, [pathname, user?.id]);

  useEffect(() => {
    if (!accountOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !accountRef.current?.contains(event.target)) setAccountOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAccountOpen(false);
        accountRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountOpen]);

  async function handleLogout() {
    setLogoutFailed(false);
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      setLogoutFailed(true);
      setSigningOut(false);
    }
  }

  return (
    <>
      <a className="skipLink" href="#main-content">Skip to content</a>
      <header className="compactHeader">
        <div className="compactHeaderInner">
          <Link href="/vault" className="brandWordmark" aria-label="ShadowFox home">
            <img className="brandRealLogo" src="/icons/shadowfox-192.png" width={64} height={64} alt="" />
            <span>
              <span className="brandTitle">Shadow<span>Fox</span></span>
              <span className="brandSubtitle">Sports Card Vault</span>
            </span>
          </Link>
          <div className="headerActions">
            {user ? <>
              <Link href="/manual" aria-label="Add a card" className="btn primary headerAddButton"><VaultIcon name="plus" size={16} /> <span>Add a card</span></Link>
              <div className="accountMenu" ref={accountRef}>
                <button className="accountMenuTrigger" type="button" aria-label="Account menu" aria-expanded={accountOpen} aria-controls="account-dropdown" onClick={() => setAccountOpen((open) => !open)}>
                  <span aria-hidden="true">{(user.email?.charAt(0) || "C").toUpperCase()}</span>
                </button>
                {accountOpen ? <div className="accountDropdown" id="account-dropdown">
                  <div className="accountDropdownIdentity"><span className="eyebrow">Your account</span><span>{user.email || "Collector"}</span><span>Web version 2.0.0 · Android installer 1.0.0</span></div>
                  <Link className="mobileTool" href="/sets" onClick={() => setAccountOpen(false)}><VaultIcon name="grid" size={16} /> Set completion</Link>
                  <Link className="mobileTool" href="/binders" onClick={() => setAccountOpen(false)}><VaultIcon name="binder" size={16} /> Binders</Link>
                  <Link className="mobileTool" href="/want-list" onClick={() => setAccountOpen(false)}><VaultIcon name="heart" size={16} /> Want list</Link>
                  <Link className="mobileTool" href="/market" onClick={() => setAccountOpen(false)}><VaultIcon name="chart" size={16} /> Market pricing</Link>
                  <Link className="mobileTool" href="/transactions" onClick={() => setAccountOpen(false)}><VaultIcon name="chart" size={16} /> Purchases &amp; sales</Link>
                  <Link href="/backup" onClick={() => setAccountOpen(false)}><VaultIcon name="arrow" size={16} /> Sync & Backup Centre</Link>
                  <Link href="/beta" onClick={() => setAccountOpen(false)}><VaultIcon name="arrow" size={16} /> Feedback &amp; bugs</Link>
                  <Link href="/help" onClick={() => setAccountOpen(false)}><VaultIcon name="arrow" size={16} /> Help Centre</Link>
                  <Link href="/install" onClick={() => setAccountOpen(false)}><VaultIcon name="arrow" size={16} /> Install Card Vault</Link>
                  <Link href="/account" onClick={() => setAccountOpen(false)}><VaultIcon name="shield" size={16} /> Account settings</Link>
                  {adminUserId === user.id ? <Link href="/admin" onClick={() => setAccountOpen(false)}><VaultIcon name="shield" size={16} /> Admin</Link> : null}
                  {logoutFailed && <p role="alert">Could not sign out. Please try again.</p>}
                  <button type="button" onClick={handleLogout} disabled={signingOut}><VaultIcon name="logout" size={16} /> {signingOut ? "Signing out…" : "Log Out"}</button>
                </div> : null}
              </div>
            </> : !loading ? <>
              <Link href="/shop" className="navLink guestScanLink">Shop cards</Link>
              {pathname === "/login" ? <Link href="/help" className="btn secondary">Help Centre</Link> : <Link href={pathname === "/vault" || pathname === "/" ? "#sign-in" : "/login"} className="btn primary">Sign in</Link>}
            </> : <span className="headerAuthLoading" aria-label="Checking sign-in" />}
          </div>
        </div>
      </header>
      {user && adminUserId===user.id?<Alerts compact/>:null}
      {user ? <nav className="mobileNav" aria-label="Mobile navigation">
        {navigation.map((item) => <Link key={item.href} href={item.href} aria-label={item.icon === "cup" ? "Tim Horton Collections" : undefined} className={`mobileNavLink${isVaultRouteActive(pathname, item.href) ? " mobileNavLinkActive" : ""}`} aria-current={isVaultRouteActive(pathname, item.href) ? "page" : undefined}><VaultIcon name={item.icon} size={20} /><span>{item.label}</span></Link>)}
      </nav> : null}
    </>
  );
}

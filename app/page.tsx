"use client";

import CollectorGreeting from "@/components/CollectorGreeting";
import BetaChecklist from "@/components/BetaChecklist";
import Welcome from "@/components/Welcome";
import {notifyFailure} from "@/lib/report-error";
import Link from "next/link";
import PageShell from "@/components/PageShell";
import LoginPanel from "@/components/LoginPanel";
import CollectionGrid from "@/components/CollectionGrid";
import VaultIcon from "@/components/VaultIcon";
import { useEffect, useState } from "react";
import { loadOverview } from "@/lib/storage";
import { useAuth } from "@/components/AuthProvider";
import { PAGE_CONTENT_DEFAULTS } from "@/lib/content/defaults";

type HomeContent = typeof PAGE_CONTENT_DEFAULTS.homepage;
const cad = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });

export default function HomePage() {
  const { user, loading } = useAuth();
  const [refresh, setRefresh]=useState(0);
  useEffect(()=>{
    function reload(){setRefresh(n=>n+1);}
    function storage(event:StorageEvent){if(event.key==="shadowfox-upload-event")reload();}
    window.addEventListener("vault-uploaded",reload);
    window.addEventListener("storage",storage);
    window.addEventListener("online",reload);
    return ()=>{window.removeEventListener("vault-uploaded",reload);window.removeEventListener("storage",storage);window.removeEventListener("online",reload);};
  },[]);
  const [summary,setSummary]=useState<Awaited<ReturnType<typeof loadOverview>>|null>(null);
  const [error, setError] = useState("");
  const [cardsLoading, setCardsLoading] = useState(true);
  const [content, setContent] = useState<HomeContent>(PAGE_CONTENT_DEFAULTS.homepage);

  useEffect(() => {
    fetch("/api/content/homepage", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => setContent({ ...PAGE_CONTENT_DEFAULTS.homepage, ...(json?.content || {}) }))
      .catch(() => {});
  }, []);
  useEffect(() => {
    let active = true;
    const controller=new AbortController();
    setSummary(null);
    setError("");
    setCardsLoading(true);
    if (user) {
      loadOverview(controller.signal).then((next) => { if (active) setSummary(next); })
        .catch((e) => { if(active)void notifyFailure("overview"); if (active) setError(e.message || "Failed to load cards"); })
        .finally(() => { if (active) setCardsLoading(false); });
    }
    return () => { active = false; controller.abort(); };
  }, [user?.id,refresh]);

  const recentCards=summary?.recent??[];
  const valuedEntries=summary?.valued??0;

  if (loading) return <PageShell><section className="panel" role="status">Opening your vault…</section></PageShell>;

  if (!user) {
    return (
      <PageShell>
        <section className="vaultLanding">
          <div className="vaultLandingCopy">
            <div className="vaultEyebrow">{content.heroEyebrow}</div>
            <h1 className="vaultDisplayTitle">{content.heroTitle === PAGE_CONTENT_DEFAULTS.homepage.heroTitle ? <>Track your <span>collection</span> like a pro</> : content.heroTitle}</h1>
            <p className="vaultWelcomeCopy">{content.heroSubtitle}</p>
            <div className="buttonRow"><Link href={content.primaryHref} className="btn primary"><VaultIcon name="scan" size={18} />{content.primaryLabel}</Link><Link href={content.secondaryHref} className="btn secondary">{content.secondaryLabel}</Link></div>
            <div className="vaultFeatureList">
              <div><VaultIcon name="scan" size={20} /><div><strong>{content.feature1Title}</strong><p>{content.feature1Text}</p></div></div>
              <div><VaultIcon name="chart" size={20} /><div><strong>{content.feature2Title}</strong><p>{content.feature2Text}</p></div></div>
              <div><VaultIcon name="binder" size={20} /><div><strong>{content.feature3Title}</strong><p>{content.feature3Text}</p></div></div>
            </div>
          </div>
          <div className="vaultLoginCard" id="sign-in">
            <h2>{content.loginHeading}</h2>
            <p className="vaultWelcomeCopy">{content.loginText}</p>
            <LoginPanel />
          </div>
        </section>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div className="vaultOverviewHeading">
        <div className="overviewTitle">
          <CollectorGreeting className="overviewGreeting" />
          <h1 className="pageTitle">Overview</h1>
        </div>
        <Link className="btn secondary" aria-label="Scan from overview" href="/scan"><VaultIcon name="scan" size={18}/>Scan a card</Link>
      </div>
      <BetaChecklist key={user.id}/>
      {error ? <section className="panel" role="alert">{error} <button className="btn ghost" onClick={()=>setRefresh(n=>n+1)}>Retry loading overview</button></section> : null}
      {!cardsLoading && !error && summary && <section className="overviewNumbers" aria-label="Vault totals">
        <div><span><VaultIcon name="stack" size={17} />Total cards</span><strong className="kpiValue">{summary.total}</strong></div>
        <div><span><VaultIcon name="grid" size={17} />Unique cards</span><strong>{summary.entries}</strong></div>
        <Link href="/analytics"><span><VaultIcon name="trend" size={17} />Saved estimates (CAD) <VaultIcon name="arrow" size={15} /></span>
          <strong>{valuedEntries ? cad.format(summary.value) : "—"}</strong>
          <small>{valuedEntries} of {summary.entries} entries valued</small>
        </Link>
      </section>}
      <div className="vaultSectionHeading"><h2>Recently added</h2><Link className="vaultTextLink" href="/collection">View all <VaultIcon name="arrow" size={16} /></Link></div>
      {!error && (cardsLoading ? <section className="panel" role="status">Loading your cards…</section> : recentCards.length ? <CollectionGrid cards={recentCards} /> : <Welcome><section className="vaultEmptyState"><VaultIcon name="binder" size={34} /><h2>Your collection starts here.</h2><p>Scan a card or enter the details yourself. Every card has a place.</p><div className="buttonRow"><Link className="btn primary" href="/scan"><VaultIcon name="scan" size={18} />Scan a card</Link><Link className="btn secondary" href="/manual">Add manually</Link></div></section></Welcome>)}
    </PageShell>
  );
}

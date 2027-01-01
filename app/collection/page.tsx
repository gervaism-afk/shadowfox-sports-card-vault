"use client";

import "./collection.css";
import CollectorGreeting from "@/components/CollectorGreeting";
import Welcome from "@/components/Welcome";
import {notifyFailure} from "@/lib/report-error";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import PageShell from "@/components/PageShell";
import AuthGate from "@/components/AuthGate";
import { useAuth } from "@/components/AuthProvider";
import VaultIcon from "@/components/VaultIcon";
import BulkCollectionActions from "@/components/BulkCollectionActions";
import CollectionExport from "@/components/CollectionExport";
import { filterDescription } from "@/lib/collection-export";
import CollectionControls from "@/components/CollectionControls";
import CollectionTable from "@/components/CollectionTable";
import CollectionGrid from "@/components/CollectionGrid";
import { defaultFilters } from "@/lib/defaults";
import { loadCards } from "@/lib/storage";
import { Filters, SortKey, ViewMode, CardRecord } from "@/lib/types";
import { filterCards, sortCards, totalCards, totalValue, uniqueCards } from "@/lib/utils";
import { PAGE_CONTENT_DEFAULTS } from "@/lib/content/defaults";

type PageContent = typeof PAGE_CONTENT_DEFAULTS.collection;
const cad = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });

export default function CollectionPage() {
  const { user } = useAuth();
  return <PersonalCollection key={user?.id ?? "guest"} />;
}

function PersonalCollection() {
  const { user } = useAuth();
  const [removed,setRemoved]=useState(false);
  useEffect(()=>{
    const url=new URL(window.location.href);
    if(url.searchParams.get("removed")==="1"){
      setRemoved(true);url.searchParams.delete("removed");
      window.history.replaceState(window.history.state,"",url);
    }
  },[]);
  const [refresh, setRefresh]=useState(0);
  useEffect(()=>{
    function reload(){setRefresh(n=>n+1);}
    function storage(event:StorageEvent){if(event.key==="shadowfox-upload-event")reload();}
    window.addEventListener("vault-uploaded",reload);
    window.addEventListener("storage",storage);
    window.addEventListener("online",reload);
    return ()=>{window.removeEventListener("vault-uploaded",reload);window.removeEventListener("storage",storage);window.removeEventListener("online",reload);};
  },[]);
  const [cards, setCards] = useState<CardRecord[]>([]);
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [valueFilter, setValueFilter] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("newest");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [error, setError] = useState("");
  const [cardsLoading, setCardsLoading] = useState(true);
  const [content, setContent] = useState<PageContent>(PAGE_CONTENT_DEFAULTS.collection);

  useEffect(() => {
    let active = true;
    const controller=new AbortController();
    setCards([]);
    setError("");
    setCardsLoading(true);
    if (user) {
      loadCards(controller.signal).then((next) => { if (active) setCards(next); })
        .catch((e) => { if(active)void notifyFailure("collection"); if (active) setError(e.message || "Failed to load collection"); })
        .finally(() => { if (active) setCardsLoading(false); });
    }
    return () => { active = false; controller.abort(); };
  }, [user?.id,refresh]);
  useEffect(() => {
    fetch("/api/content/collection", { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => setContent({ ...PAGE_CONTENT_DEFAULTS.collection, ...(json?.content || {}) }))
      .catch(() => {});
  }, []);
  const filtered = useMemo(() => sortCards(filterCards(cards, filters).filter(card => { const value=Number(card.estimatedValueCad)||0; return valueFilter==="all" || (valueFilter==="unpriced" && value<=0) || (valueFilter==="priced" && value>0) || (valueFilter==="premium" && value>=50) || (valueFilter==="duplicates" && card.quantity>1); }), sortKey), [cards, filters, sortKey, valueFilter]);
  const valuedEntries = filtered.filter((card) => Number(card.estimatedValueCad) > 0).length;
  const hasFilters = Object.values(filters).some(Boolean) || valueFilter !== "all";
  function clearFilters() {
    setFilters({ ...defaultFilters });
    setValueFilter("all");
  }


  return (
    <AuthGate>
      <PageShell>
        {removed&&<div className="workflowNotice" role="status">Card moved to Recently deleted. <Link className="vaultTextLink" href="/backup#history">Recover card</Link></div>}
        <div className="collectionHeading">
          <CollectorGreeting className="overviewGreeting" />
          <h1 className="pageTitle">{content.title}</h1>
          {!cardsLoading && !error && (cards.length === 0 ? <span role="status">No cards yet</span> : <span><strong className="kpiValue">{totalCards(filtered)}</strong> total · {uniqueCards(filtered)} unique</span>)}
        </div>
        {error ? <section className="panel" role="alert">{error} <button className="btn ghost" onClick={()=>setRefresh(n=>n+1)}>Retry loading cards</button></section> : null}
        <Welcome disabled={cardsLoading||!!error||cards.length>0||hasFilters||removed}>
        <CollectionControls cards={cards} filters={filters} setFilters={setFilters} sortKey={sortKey} setSortKey={setSortKey} viewMode={viewMode} setViewMode={setViewMode}>
          {hasFilters && filtered.length > 0 && <button className="vaultTextButton" type="button" onClick={clearFilters}>Clear filters</button>}
          <select id="value-filter" aria-label="Quick collection views" className="input" value={valueFilter} onChange={e=>setValueFilter(e.target.value)}><option value="all">All matching cards</option><option value="unpriced">Needs pricing</option><option value="priced">Priced cards</option><option value="premium">Premium cards — $50+ CAD each</option><option value="duplicates">Multiple copies</option></select>
        </CollectionControls>
        <div className="collectionActions">
          <span>{filtered.length} {hasFilters ? "matching " : ""}{filtered.length === 1 ? "entry" : "entries"}</span>
          <CollectionExport cards={cards} filtered={filtered} disabled={cardsLoading || !!error} description={filterDescription(filters)+(valueFilter==="all"?"":" · Quick view: "+valueFilter)}/>
          {!cardsLoading&&!error?<BulkCollectionActions cards={filtered} scopeKey={JSON.stringify([filters,valueFilter])} onSaved={async()=>setCards(await loadCards())}/>:null}
        </div>
        {!error && (cardsLoading ? <section className="panel" role="status">Loading cards…</section> : !filtered.length ? <section className="vaultEmptyState"><VaultIcon name="binder" size={32} /><h2>{hasFilters ? "No matching cards" : content.emptyTitle}</h2><p>{hasFilters ? "Try a different search or clear your filters." : content.emptyText}</p>{hasFilters ? <button className="btn secondary" type="button" onClick={clearFilters}>Clear filters</button> : <Link className="btn primary" href="/scan"><VaultIcon name="scan" size={18} />Scan your first card</Link>}</section> : <CollectionResults key={JSON.stringify([filters,sortKey,valueFilter])} cards={filtered} mode={viewMode}/>)}
        </Welcome>
        {!cardsLoading && !error && filtered.length > 0 ? <footer className="vaultGalleryFooter"><span>{valuedEntries ? `Saved estimates: ${cad.format(totalValue(filtered))} CAD · ${valuedEntries} of ${filtered.length} entries valued` : "No estimates saved yet."}</span><Link href="/analytics">View insights <VaultIcon name="arrow" size={14} /></Link></footer> : null}
      </PageShell>
    </AuthGate>
  );
}

const pageSize=60;
function CollectionResults({cards,mode}:{cards:CardRecord[];mode:ViewMode}){
  const [requested,setRequested]=useState(1);
  const pages=Math.ceil(cards.length/pageSize);
  const page=Math.min(requested,pages);
  const first=(page-1)*pageSize;
  const visible=cards.slice(first,first+pageSize);
  function jump(next:number){
    setRequested(next);
    const top=document.getElementById("collection-results");
    top?.focus({preventScroll:true});
    top?.scrollIntoView({block:"start"});
  }
  function controls(position:string){
    return pages>1?<nav className="collectionPager" aria-label={"Collection pages "+position}>
      <span aria-live="polite">{first+1}–{first+visible.length} of {cards.length}</span>
      <div>
        <button type="button" className="btn ghost" disabled={page===1} onClick={()=>jump(page-1)}>Previous</button>
        <select className="input" aria-label={"Go to page "+position} value={page} onChange={e=>jump(Number(e.target.value))}>
          {Array.from({length:pages},(_,i)=><option key={i} value={i+1}>{i+1} / {pages}</option>)}
        </select>
        <button type="button" className="btn ghost" disabled={page===pages} onClick={()=>jump(page+1)}>Next</button>
      </div>
    </nav>:null;
  }
  return <div id="collection-results" tabIndex={-1}>
    {controls("top")}
    {mode==="list"?<CollectionTable cards={visible}/>:<CollectionGrid cards={visible}/>}
    {controls("bottom")}
  </div>;
}

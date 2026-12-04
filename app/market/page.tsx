"use client";
import { useEffect, useState } from "react";
import {useAuth} from '@/components/AuthProvider';
import AutomaticSoldPrices from '@/components/AutomaticSoldPrices';
import {loadCards} from '@/lib/storage';
import AuthGate from "@/components/AuthGate";
import PageShell from "@/components/PageShell";
import SoldPriceEstimator from "@/components/SoldPriceEstimator";
import { ebaySoldUrl, ebayActiveUrl } from "@/lib/matching";
import type { CardRecord } from "@/lib/types";

export default function MarketPage() {
  const {user}=useAuth();
  const [owned,setOwned]=useState<CardRecord[]>([]);
  const [selected,setSelected]=useState('');
  const [error,setError]=useState('');
  useEffect(()=>{let active=true;setOwned([]);setSelected('');setCard({});setEstimate(null);setError('');if(user)loadCards().then(cards=>{if(active)setOwned(cards);}).catch(()=>{if(active)setError('Your saved cards could not load. Manual research is still available.');});return()=>{active=false;};},[user?.id]);
  const [card,setCard]=useState<Partial<CardRecord>>({});
  const [estimate,setEstimate]=useState<number|null>(null);
  const [asking,setAsking]=useState(70);
  const fields=["player","year","brand","set","cardNumber","parallel","gradingCompany","grade"] as const;
  const labels=["Player","Year","Brand","Set","Card number","Parallel","Grading company","Grade"];
  const ready=Boolean(card.player?.trim());
  return <AuthGate><PageShell title="Market Pricing Center">
    <section className="panel"><p className="helperText">Research raw or graded cards without adding them to your collection. Match the exact card and condition before comparing sales.</p>
    <label className="label">Research a saved card<select className="input" value={selected} onChange={e=>{const next=owned.find(c=>c.id===e.target.value);setSelected(next?.id||'');setCard(next||{});setEstimate(null);}}><option value="">Enter details manually</option>{owned.map(c=><option key={c.id} value={c.id}>{[c.player,c.year,c.brand,c.set,c.cardNumber&&`#${c.cardNumber}`,c.parallel,c.gradingCompany,c.grade].filter(Boolean).join(' · ')}</option>)}</select></label>
    <p className="helperText">Automatic completed-sale lookup is available for saved cards, subject to the shared monthly lookup allowance. For unsaved cards, use the research links and manual sale review below.</p>
    {error?<p role="status">{error}</p>:null}
    <div className="transactionFields">{fields.map((field,i)=><label key={field} className="label">{labels[i]}<input className="input" value={card[field]||""} onChange={e=>{setSelected('');setCard(c=>({...c,[field]:e.target.value}));setEstimate(null);}}/></label>)}</div>
    {selected?<AutomaticSoldPrices key={selected} cardId={selected} researchOnly onApply={value=>setEstimate(value)}/>:null}
    {ready?<><div className="buttonRow" style={{marginTop:16}}><a className="btn primary" href={ebaySoldUrl(card)} target="_blank" rel="noreferrer">eBay sold listings</a><a className="btn ghost" href={ebayActiveUrl(card)} target="_blank" rel="noreferrer">Active listings</a></div><SoldPriceEstimator key={JSON.stringify(card)} card={card} onApply={value=>setEstimate(value)}/></>:<p className="helperText">Enter a player to begin research.</p>}
    {estimate!==null?<div className="softPanel" style={{marginTop:16}}><h2>Research result</h2><p>Median reviewed sales: <strong>${estimate.toFixed(2)} CAD</strong></p><label className="label">Asking price percentage<input className="input" type="number" min={0} max={1000} value={asking} onChange={e=>setAsking(Math.min(1000,Math.max(0,Number(e.target.value)||0)))}/></label><p>Suggested asking price: <strong>${(estimate*asking/100).toFixed(2)} CAD</strong></p><p className="helperText">Before fees and shipping. Research only; no collection values are changed.</p></div>:null}
    </section></PageShell></AuthGate>;
}

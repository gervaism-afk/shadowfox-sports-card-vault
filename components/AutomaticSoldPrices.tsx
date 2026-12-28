"use client";
import {useEffect,useState} from 'react';import {supabase} from '@/lib/supabase';
import type {SoldListing} from '@/lib/apify-sold-results';
import type {PriceEvidence} from '@/lib/price-evidence';
import {estimateConfirmedSales} from '@/lib/pricing';
type Result={status:string;message?:string;checkedAt?:string;matchedCount?:number;fx?:{rate:number;date:string}|null;estimateCad?:number|null;items?:(SoldListing&{excludedReason:string|null})[]};
export default function AutomaticSoldPrices({cardId,onApply,researchOnly=false}:{cardId:string;onApply?:(value:number,evidence:PriceEvidence)=>void;researchOnly?:boolean}){
 const [result,setResult]=useState<Result>({status:'pending'});
 const [selected,setSelected]=useState<number[]>([]);
 const sales=(result.items||[]).filter((_,i)=>selected.includes(i)).filter(item=>!item.excludedReason&&item.amount!=null&&(item.currency==='CAD'||item.currency==='USD'));
 let estimate:number|null=null;
 try{if(sales.length)estimate=estimateConfirmedSales(sales.map((item,i)=>({id:String(i),amount:item.amount!,currency:item.currency as 'CAD'|'USD',context:item.title})),result.fx?.rate).estimateCad;}catch{}
 useEffect(()=>{setSelected([]);setResult({status:'pending'});const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;let attempts=0;
  let waiting=false;
  function resume(){
    if(waiting&&!document.hidden&&navigator.onLine&&!controller.signal.aborted)void load();
  }
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('online',resume);
  async function load(){
    waiting=document.hidden||!navigator.onLine;
    if(waiting||controller.signal.aborted)return;
    try{const {data}=await supabase!.auth.getSession();if(controller.signal.aborted)return;const response=await fetch('/api/pricing/sold?cardId='+encodeURIComponent(cardId),{headers:{Authorization:`Bearer ${data.session?.access_token||''}`},signal:controller.signal,cache:'no-store'});const json=await response.json();if(!response.ok)throw Error(json.error||'Could not load sold prices.');setResult(json);if(json.status==='pending'&&++attempts<12)timer=setTimeout(load,attempts<=2?5000:12000);else if(json.status==='pending')setResult({status:'pending-later',message:'The lookup is still running. Reopen this card in a moment to see the result.'});}catch{if(!controller.signal.aborted)setResult({status:'unavailable',message:'Sold prices are temporarily unavailable. You can still use manual price review.'});}}
  void load();return()=>{controller.abort();document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);if(timer)clearTimeout(timer);};
 },[cardId]);
 return <section className="softPanel automaticSoldPrices" style={{marginTop:16,overflowWrap:'anywhere'}} aria-label="Automatic sold prices">
 <h3>Recent sold prices</h3>
 {result.status==='pending'?<p className="helperText" role="status">Looking up completed sales… Your card is ready to use while this loads.</p>:null}
 {result.estimateCad!=null?<p><strong>${result.estimateCad.toFixed(2)} CAD</strong> median · {result.matchedCount} matching sales</p>:null}
 {result.fx?<p className="helperText">USD converted at {result.fx.rate.toFixed(4)} CAD per USD · Bank of Canada rate dated {result.fx.date}</p>:null}
 {result.message?<p className="helperText">{result.message}</p>:null}
 {result.checkedAt?<p className="helperText">Checked {new Date(result.checkedAt).toLocaleString()} · eBay Canada via Apify · cached for 24 hours</p>:null}
 {result.items?.length?<details><summary>Review sold listings and excluded matches</summary><p className="helperText">Select only sales you have checked against the exact card and condition. No sales are selected automatically.</p><ul>
 {result.items.map((item,index)=><li key={item.url||index} style={{margin:'12px 0'}}>
 {onApply&&!item.excludedReason&&item.amount!=null?<label><input type="checkbox" aria-label={`Use sale ${index+1}`} checked={selected.includes(index)} onChange={e=>setSelected(previous=>e.target.checked?[...previous,index]:previous.filter(i=>i!==index))}/> Use this reviewed sale </label>:null}
 {item.url?<a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>:item.title}
 <p className="helperText">{item.bestOfferAccepted?'Accepted offer amount hidden':item.amount!=null?`${item.currency} $${item.amount.toFixed(2)}`:'Price unavailable'} · {item.soldAt||'Date unavailable'}{item.excludedReason?` · Excluded: ${item.excludedReason}`:' · Eligible for review'}</p></li>)}
 </ul></details>:null}
 {onApply&&selected.length?<div className="buttonRow"><p>{estimate===null?'Currency conversion is unavailable.':`Selected median: $${estimate.toFixed(2)} CAD`}</p><button className="btn primary" disabled={estimate===null} onClick={()=>{
 if(estimate===null)return;
 onApply(estimate,{checkedAt:result.checkedAt||new Date().toISOString(),method:'reviewed-sales',sourceLabel:'eBay completed sales via Apify · collector reviewed',sourceUrl:'https://www.ebay.ca/',estimateCad:estimate,sales:sales.map(item=>({amount:item.amount!,currency:item.currency as 'CAD'|'USD',context:[item.title,item.soldAt,item.url].filter(Boolean).join(' · ').slice(0,350)})),...(result.fx?{fxRate:result.fx.rate,fxDate:result.fx.date}:{})});
 }}>{researchOnly?'Use selected sales for research':'Apply selected sales to card draft'}</button></div>:null}
 <p className="helperText">{researchOnly?'Research does not change collection values.':'Review sales before applying. Save Changes on the card to keep an estimate.'} Hidden Best Offers, pick-lists and different variants are excluded.</p></section>;
}

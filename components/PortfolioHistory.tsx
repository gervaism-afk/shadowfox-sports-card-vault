"use client";
import {useEffect,useRef,useState} from 'react';
import {useAuth} from './AuthProvider';
import {capturePortfolioSnapshot,loadPortfolioHistory,type PortfolioSnapshot} from '@/lib/portfolio';
export default function PortfolioHistory(){
 const {user}=useAuth();
 const owner=useRef(user?.id);owner.current=user?.id;
 const [rows,setRows]=useState<PortfolioSnapshot[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;setRows([]);setError('');if(user)loadPortfolioHistory().then(r=>{if(active)setRows(r);}).catch(()=>{if(active)setError('Portfolio history could not load. Try again.');});return()=>{active=false;};},[user?.id]);
 async function capture(){const uid=owner.current;setBusy(true);setError('');try{await capturePortfolioSnapshot();const history=await loadPortfolioHistory();if(uid===owner.current)setRows(history);}catch{if(uid===owner.current)setError('Could not save today’s snapshot. Your collection is unchanged.');}finally{if(uid===owner.current)setBusy(false);}}
 const latest=rows[0],first=rows[rows.length-1];
 function download(){const csv=['Date (UTC),Estimated value CAD,Copies,Priced copies,Entries,Captured at',...rows.map(r=>[r.observed_on,r.value_cad,r.copies,r.priced_copies,r.entries,r.captured_at].join(','))].join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='shadowfox-portfolio-history.csv';a.click();URL.revokeObjectURL(url);}
 return <section className="chartPanel" style={{marginTop:16}} aria-label="Portfolio history"><h2>Portfolio history</h2>
 <p className="helperText">Save an observed valuation to compare your collection over time. Today’s snapshot replaces any earlier snapshot for the same UTC date. Earlier dates stay unchanged. Changes include additions, removals and estimate edits; they are not investment returns. Unpriced cards contribute $0. No past values are reconstructed.</p>
 <div className="buttonRow"><button className="btn primary" disabled={busy||!user} onClick={()=>void capture()}>{busy?'Saving snapshot…':'Save today’s snapshot'}</button><button className="btn ghost" disabled={!rows.length||busy} onClick={download}>Export history CSV</button></div>
 {error?<p role="alert">{error}</p>:null}
 {rows.length>1?<p>Change since {first.observed_on}: <strong>${(Number(latest.value_cad)-Number(first.value_cad)).toFixed(2)} CAD</strong></p>:null}
 {!rows.length?<p className="helperText">No snapshots yet. Save today’s snapshot to start your history.</p>:<div style={{overflowX:'auto'}}><table className="table"><caption>Observed collection values · CAD · UTC dates</caption><thead><tr><th scope="col">Date</th><th scope="col">Estimated value</th><th scope="col">Copies</th><th scope="col">Priced copies</th></tr></thead><tbody>{rows.map(r=><tr key={r.observed_on}><td>{r.observed_on}</td><td>${Number(r.value_cad).toFixed(2)}</td><td>{r.copies}</td><td>{r.priced_copies}</td></tr>)}</tbody></table></div>}
 </section>;
}

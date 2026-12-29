"use client";
import {useState} from "react";
import {adminRequest} from "@/lib/admin-request";
import type {timeline} from "@/lib/io-timeline";

type Report={asOf:string;last?:string;stale:boolean;intervals:ReturnType<typeof timeline>};
const time=(s:string)=>new Date(s).toLocaleTimeString();
const size=(n:number)=>n<1024?n+" B":n<1048576?(n/1024).toFixed(1)+" KiB":(n/1048576).toFixed(2)+" MiB";
export default function IoTimeline(){
  const [end,setEnd]=useState(""),[report,setReport]=useState<Report|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  async function load(){
    setBusy(true);setReport(null);setError("");
    try{setReport(await adminRequest("/api/admin/io"+(end?"?end="+encodeURIComponent(new Date(end).toISOString()):"")));}
    catch(e){setError(e instanceof Error?e.message:"Could not load activity.");}
    finally{setBusy(false);}
  }
  return <section className="panel">
    <h2>Disk I/O history</h2>
    <p className="helperText">Review 90 minutes of database activity before a drop. Samples run every five minutes and stay available for 14 days.</p>
    <div style={{display:"flex",flexWrap:"wrap",gap:12,alignItems:"end"}}>
      <label>End time (local) · Leave blank for now<br/>
        <input type="datetime-local" style={{maxWidth:"100%"}} disabled={busy} value={end} onChange={e=>{setEnd(e.target.value);setReport(null);}}/>
      </label>
      <button className="btn ghost" disabled={busy} onClick={load}>{busy?"Loading…":"View activity"}</button>
    </div>
    {error&&<p role="alert">{error}</p>}
    {report&&<>
      <p>Through {new Date(report.asOf).toLocaleString()} · <a download={"vault-io-"+report.asOf.replace(/:/g,"-")+".json"} href={"data:application/json;charset=utf-8,"+encodeURIComponent(JSON.stringify(report,null,2))}>Download report</a></p>
      {report.stale&&<p role="alert">No recent sample for this end time. Missing data does not mean zero activity.</p>}
      {!report.intervals.length&&<p>Two samples are needed for an interval. Try another end time or check again in five minutes.</p>}
      {report.intervals.map(({start,end,io,features,jobs,warnings})=><details key={end} style={{padding:"12px 0",borderTop:"1px solid #8885"}}>
        <summary style={{cursor:"pointer"}}>{time(start)} – {time(end)} · {io?size(io.readBytes)+" read · "+size(io.writeBytes)+" written":"I/O unavailable"} {jobs.length>0?" · "+jobs.map(j=>j.name).join(", "):""} {warnings.length?" · Check interval":""}</summary>
        {warnings.map(w=><p key={w}>{w}</p>)}
        {jobs.map(j=><p key={j.name+j.start}>{j.name} · {time(j.start)} – {j.end?time(j.end):"in progress"} · {j.state}</p>)}
        {io&&<p className="helperText">Background writes {size(io.backgroundWriteBytes)} · Autovacuum writes {size(io.vacuumWriteBytes)} · File growth {size(io.extensionBytes)} · Transaction log {size(io.walBytes)}</p>}
        <dl className="adminStatusList">{features.map(f=><div key={f.name}>
          <dt>{f.name} · {f.calls} calls</dt>
          <dd>{f.readBlocks} blocks read · {f.dirtiedBlocks} changed · {f.tempBlocks} temporary · {size(f.walBytes)} logged · {f.ms} ms</dd>
        </div>)}</dl>
      </details>)}
      <p className="helperText">PostgreSQL totals include background activity. Feature estimates use completed statements. Changed blocks may be written later. These figures cannot measure Supabase’s host activity or prove what consumed disk credits.</p>
    </>}
  </section>;
}

import Link from "next/link";
import {assess,type Readiness} from "@/lib/beta-readiness";
import css from "./readiness.module.css";

type Data=Parameters<typeof assess>[0];
const reviewDate=(n:number)=>new Date(n).toLocaleString("en-CA",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"});

export default function LaunchReadiness({data,health,goal,stale}:{
 data:Omit<Data,"readiness">&{readiness?:Readiness};health:string;goal:number;stale:boolean;
}){
 const r=data.readiness;
 if(!r)return null;
 const a=assess({...data,readiness:r},health,goal,stale);
 const left=Math.ceil(a.remaining/3600000);
 const next=a.checks.find(c=>!c.pass);
 const tone=a.pending?"wait":a.blocked?"red":next?"gold":"green";
 const users=data.roster.length;
 return <section aria-labelledby="launch-heading" className={css.box} data-tone={tone}>
   <div className={css.top}>
     <div>
       <div className={css.label}>14-day beta progress</div>
       <h3 id="launch-heading">Launch readiness</h3>
       <strong className={css.state}>{a.state}</strong>
     </div>
     <div className={css.score}><b>{a.pending?"—":a.score+"%"}</b>
       <small>{a.pending?"Awaiting update":a.passed+" of "+a.checks.length+" checks"}</small>
     </div>
   </div>
   <div className={css.line}>
     <strong>{!a.end?"Awaiting first tester":!left?"Review due":Math.floor(left/24)+"d "+left%24+"h left"}</strong>
     {a.end&&<small>Review {reviewDate(a.end)}</small>}
   </div>
   <progress max={14} value={a.progress} aria-label="14-day beta elapsed"/>
   <div className={css.metrics}>
     <div><strong>{r.visitors} of {users}</strong><small>Visited</small></div>
     <div><strong>{r.returning}</strong><small>Returned</small></div>
     <div><strong>{r.resolved} / {r.resolved+r.openBugs}</strong><small>Bugs resolved</small></div>
     <div><strong>{r.alerts}</strong><small>Open system alerts</small></div>
   </div>
   <div className={css.features}>
     {a.features.map(f=><div key={f.name}><small>{f.name}</small>
       <b>{f.n} of {users}</b><progress value={f.n} max={users||1} aria-label={f.name+" by testers"}/></div>)}
   </div>
   <div className={css.action}><b>Next step</b> {a.pending?"Wait for a fresh system check.":next?.href?<Link href={next.href}>{next.action}</Link>:next?.action??"Review the results before opening registration."}</div>
   <details>
     <summary>View checks and recommended actions</summary>
     <ul>{a.checks.map(c=><li key={c.label}>
       <span data-status={c.pass?"green":c.urgent?"red":"gold"}>{c.pass?"Passed":c.urgent?"Review":"Pending"}</span>
       <div><b>{c.label}</b>{!c.pass&&<small>{c.href?<Link href={c.href}>{c.action}</Link>:c.action}</small>}</div>
     </li>)}</ul>
     <p>Each check counts equally. App issues, overdue backups and open tester bugs take priority. This score guides a manual review. It never changes registration.</p>
     <p>Counts cover current testers during participation, including testing after day 14. Features count distinct testers. Cards must still be saved. Visits and successful Tim Hortons loads are recorded from Dec 31, 2026. Returning means visiting on two different UTC dates.</p>
     <p>{r.reported} reports during participation. Bug resolution counts those reports only. The open bug check also covers older unresolved reports from current testers.</p>
   </details>
 </section>;
}

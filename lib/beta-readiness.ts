export type Readiness = {
  visitors:number; returning:number; tims:number; reported:number;
  resolved:number; openBugs:number; alerts:number;
};
type Input={
  checked:string; started:string|null; backup:string|null; readiness:Readiness;
  roster:{cards:number;scans:number}[]; bugs:number;
};
const day=86400000;
export function assess(d:Input,health:string,goal:number,stale=false){
  const r=d.readiness;
  const now=Date.parse(d.checked);
  const start=d.started?Date.parse(d.started):null;
  const elapsed=start===null?0:Math.max(0,now-start);
  const remaining=Math.max(0,14*day-elapsed);
  const backupAge=d.backup?now-Date.parse(d.backup):Infinity;
  const backedUp=backupAge>=0 && backupAge<36*3600000;
  const users=d.roster.length;
  const features=[
    {name:"Cards saved",n:d.roster.filter(t=>t.cards>0).length},
    {name:"Scans completed",n:d.roster.filter(t=>t.scans>0).length},
    {name:"Tim Hortons loaded",n:r.tims}
  ];
  const missing=features.filter(f=>!f.n).map(f=>f.name.toLowerCase());
  const checks=[
    {label:"App health",pass:health==="Healthy"&&!r.alerts,urgent:health!=="Checking",action:"Review system status and outstanding alerts.",href:"/admin/system"},
    {label:"Backup within 36 hours",pass:backedUp,urgent:true,action:"Verify the latest database and photo backup.",href:"/admin/system"},
    {label:"No open tester bugs",pass:d.bugs===0&&r.openBugs===0,urgent:true,action:"Resolve open tester bugs and verify the fixes.",href:"/admin/beta#inbox"},
    {label:goal+" enrolled testers",pass:users>=goal,action:"Recruit "+Math.max(0,goal-users)+" more to reach the tester goal.",href:"/admin/beta"},
    {label:"3 visitors, 2 returning",pass:r.visitors>=3&&r.returning>=2,action:"Ask testers to revisit on a different day."},
    {label:"All 3 features tried",pass:!missing.length,action:"Arrange tests for "+missing.join(", ")+"."},
    {label:"At least 1 tester report",pass:r.reported>0,action:"Ask for feedback through Feedback & bugs."},
    {label:"14 days elapsed",pass:remaining===0,action:"Continue testing until the review date."}
  ];
  const passed=checks.filter(c=>c.pass).length;
  const blocked=checks.some(c=>!c.pass&&c.urgent);
  const pending=stale||health==="Checking";
  const state=pending?"Waiting for data":blocked?"Needs attention":passed===checks.length?"Ready for review":"Testing";
  return {checks,features,passed,state,blocked,pending,score:Math.round(100*passed/checks.length),
    end:start===null?null:start+14*day,remaining,progress:Math.min(14,elapsed/day)};
}

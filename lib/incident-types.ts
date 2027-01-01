export const labels={
  browser:"Unexpected browser error",collection:"Collection load failed",overview:"Overview load failed",
  queue:"Offline device storage unavailable",upload:"Offline upload paused",photo:"Private photo failed to load",server:"Unexpected server error",
  backup:"Backup job failed",catalog:"Catalogue service failed",identify:"Card scan service failed",
  pricing:"Price lookup failed",test:"Test alert"
} as const;
export type Code=keyof typeof labels;
export const clientCodes=["browser","collection","overview","queue","upload","photo"] as const;
export type ClientCode=typeof clientCodes[number];
export type Incident={code:Code;first_seen:string;last_seen:string;occurrences:number;acknowledged:string|null};
export type Report={incidents:Incident[];problems:string[];checked:string};
export function openCount(r:Report){
  return r.problems.length+r.incidents.filter(i=>!i.acknowledged).length;
}
export function backupWarnings(status:{latest?:{state:string;started:string};good?:{started:string;bytes:number}}|null,now:number){
  const warnings:string[]=[];
  const last=status?.latest,good=status?.good;
  if(!good||!(Date.parse(good.started)>now-36*3600000))warnings.push("No verified backup in the last 36 hours.");
  if(last?.state==="failed"||(last?.state==="running"&&Date.parse(last.started)<now-360000))
    warnings.push("Latest backup failed or timed out. Check Disaster recovery below.");
  if(good&&good.bytes>=800000000)warnings.push("Backup storage is approaching the 940 MB limit.");
  return warnings;
}

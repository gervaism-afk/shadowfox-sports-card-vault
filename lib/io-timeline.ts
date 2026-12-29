type Sample = {
  sampled_at:string;
  counters:Record<string,number[]>;
  epoch:string;
  jobs:{name:string;start:string;end:string|null;state:string}[];
};

// Inputs are newest first. Never turn a reset or a missing baseline into an activity spike.
export function timeline(samples:Sample[]) {
  return samples.slice(0,-1).map((s,i)=>{
    const before=samples[i+1];
    const warnings=new Set<string>();
    if(Date.parse(s.sampled_at)-Date.parse(before.sampled_at)>390000) warnings.add("Sampling gap");
    const reset=s.epoch!==before.epoch;
    if(reset) warnings.add("Statement counters reset or evicted");
    const delta=(name:string)=>{
      const next=s.counters[name],prev=before.counters[name];
      const diff=next.map((n,k)=>n-(prev?.[k]??0));
      if(diff.some(n=>n<0)){warnings.add(name+" counters reset");return null;}
      return diff;
    };
    const features=reset?[]:Object.keys(s.counters).filter(name=>name!=="Postgres I/O")
      .flatMap(name=>{
        const d=delta(name);
        if(!d||!d.some(Boolean))return [];
        const [calls,readBlocks,dirtiedBlocks,walBytes,tempBlocks,ms]=d;
        return [{name,calls,readBlocks,dirtiedBlocks,walBytes,tempBlocks,ms}];
      }).sort((a,b)=>b.readBlocks+b.dirtiedBlocks+b.tempBlocks-a.readBlocks-a.dirtiedBlocks-a.tempBlocks||b.walBytes-a.walBytes);
    const d=delta("Postgres I/O");
    const io=d?{readBytes:d[0],writeBytes:d[1],extensionBytes:d[2],backgroundWriteBytes:d[3],vacuumWriteBytes:d[4],walBytes:d[5]}:null;
    return {start:before.sampled_at,end:s.sampled_at,io,features,jobs:s.jobs,warnings:[...warnings]};
  });
}

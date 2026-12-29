import {createHash} from "node:crypto";
import {gzipSync,gunzipSync} from "node:zlib";

export const legacyTables=["profiles","cards","binders","binder_cards","want_list","set_checklists","card_transactions","tims_inventory","vault_devices","vault_recovery","card_history","admin_activity","portfolio_snapshots","site_content","card_image_cleanup","pricing_provider_checks","sold_price_cache","sold_price_budget"];
export const internalTables=["beta_settings","beta_invites","beta_reports","beta_mail","support_requests","incidents"];
export const requiredTables=[...legacyTables,...internalTables];
export const prefix="recovery/v1/";
export const hash=(value:Buffer|string)=>createHash("sha256").update(value).digest("hex");
export type Photo={name:string;version:string;size:number;mime:string;etag:string};
type Snapshot={at:string;tables:Record<string,unknown[]>;photos:Photo[];accounts:unknown[]};
type Item={pathname:string;size:number;uploadedAt:Date};
type Index=Record<string,{digest:string;size:number}>;
type Archive={format:1|2;commit:string;source:string;database:Snapshot;files:Index};
type Version=Pick<Photo,"name"|"version"|"etag">;
export const key=(p:Version)=>prefix+"photos/"+hash(JSON.stringify([p.name,p.version,p.etag]));
export function decode(data:Buffer,path:string):Archive{
  if(!path.endsWith("-"+hash(data)+".json.gz"))throw Error("Archive integrity");
  const result=JSON.parse(gunzipSync(data).toString()) as Archive;
  if(![1,2].includes(result.format)||!(result.format===1?legacyTables:requiredTables).every(t=>Array.isArray(result.database.tables[t]))||
    !result.database.photos.every(p=>result.files[key(p)]?.size===p.size))throw Error("Incomplete archive");
  return result;
}
export interface Store{
  inventory:()=>Promise<Item[]>;
  read:(path:string)=>Promise<Buffer>;
  write:(path:string,bytes:Buffer)=>Promise<void>;
  remove:(paths:string[])=>Promise<void>;
}
export async function backup(store:Store,exportRows:()=>Promise<string>,download:(p:Photo)=>Promise<Buffer>,stage:(s:string)=>void,photoVersions:()=>Promise<Version[]>){
  stage("database");
  const raw=await exportRows();
  const db:Snapshot=JSON.parse(raw);
  if(!Array.isArray(db.accounts)||!Array.isArray(db.photos)||!requiredTables.every(t=>Array.isArray(db.tables[t])))throw Error("Incomplete snapshot");
  const records=Object.values(db.tables).reduce((n,t)=>n+t.length,0);
  stage("storage");
  const items=await store.inventory();
  const byPath=new Map(items.map(i=>[i.pathname,i]));
  const archives=items.filter(i=>i.pathname.startsWith(prefix+"snapshots/")).sort((a,b)=>+b.uploadedAt-+a.uploadedAt||b.pathname.localeCompare(a.pathname));
  const latest=archives[0];
  const prior=latest?decode(await store.read(latest.pathname),latest.pathname).files:{};
  const files:Index={};
  let bytes=items.reduce((n,i)=>n+i.size,0);
  const reserve=(size:number)=>{bytes+=size;if(bytes>940000000)throw Error("Storage budget");};
  stage("photos");
  const queue=[...db.photos];
  async function copy(){
    while(queue.length){
      const p=queue.pop()!;
      if(!p.version||!p.name||!Number.isSafeInteger(p.size)||p.size<=0||p.size>12582912)throw Error("Invalid photo metadata");
      const path=key(p),saved=byPath.get(path);
      if(saved?.size===p.size&&prior[path]?.size===p.size){files[path]=prior[path];continue;}
      const original=await download(p);
      if(original.length!==p.size)throw Error("Size mismatch");
      if(!saved){reserve(p.size);await store.write(path,original);}
      const digest=hash(original);
      if(hash(await store.read(path))!==digest)throw Error("Photo integrity");
      files[path]={digest,size:p.size};
    }
  }
  const results=await Promise.allSettled(Array.from({length:8},copy));
  if(results.some(r=>r.status==="rejected"))throw Error("Photo copy failed");
  stage("consistency");
  const versions=new Set((await photoVersions()).map(key));
  if(db.photos.some(p=>!versions.has(key(p))))throw Error("Photo changed during copy");
  stage("verification");
  const meta=JSON.stringify({format:2,commit:process.env.VERCEL_GIT_COMMIT_SHA,source:process.env.NEXT_PUBLIC_SUPABASE_URL,files});
  const packed=gzipSync(meta.slice(0,-1)+',"database":'+raw+'}');
  const path=prefix+"snapshots/"+new Date(db.at).toISOString().slice(0,10)+"-"+hash(packed)+".json.gz";
  reserve(packed.length);
  await store.write(path,packed);
  const restored=decode(await store.read(path),path);
  if(restored.database.at!==db.at)throw Error("Wrong snapshot");
  stage("retention");
  const cutoff=Date.now()-30*86400000;
  const expired=archives.filter((a,i)=>i>=6&&+a.uploadedAt<cutoff);
  const obsolete=items.filter(i=>i.pathname.startsWith(prefix+"photos/")&&+i.uploadedAt<cutoff&&!files[i.pathname]);
  if(obsolete.length){
    const keep=new Set(Object.keys(files));
    for(const a of archives){
      if(expired.includes(a))continue;
      for(const k of Object.keys(decode(await store.read(a.pathname),a.pathname).files))keep.add(k);
    }
    if(expired.length)await store.remove(expired.map(a=>a.pathname));
    const unused=obsolete.filter(i=>!keep.has(i.pathname));
    if(unused.length)await store.remove(unused.map(a=>a.pathname));
  }else if(expired.length)await store.remove(expired.map(a=>a.pathname));
  return {row_count_total:records,photo_count:db.photos.length,stored_bytes:bytes};
}

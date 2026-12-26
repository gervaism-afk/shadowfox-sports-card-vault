import { supabase } from "./supabase";

export type SyncState = "synced" | "pending" | "conflict";
export type Device = { device_id:string; label:string; state:SyncState; last_seen:string; last_sync:string|null; revision:string|null };
export type Inventory = Record<string,number>;
export function deviceId() {
  const key="shadowfox-browser-id";
  let id=localStorage.getItem(key);
  if(!id){id=crypto.randomUUID();localStorage.setItem(key,id);}
  return id;
}
function deviceLabel() {
  const ua=navigator.userAgent;
  const os=/iPhone/.test(ua)?"iPhone":/iPad/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)?"iPad":
    /Android/.test(ua)?"Android":/Windows/.test(ua)?"Windows PC":/Mac/.test(ua)?"Mac":"Computer";
  const browser=/Edg/.test(ua)?"Edge":/Firefox|FxiOS/.test(ua)?"Firefox":/Chrome|CriOS/.test(ua)?"Chrome":/Safari/.test(ua)?"Safari":"Browser";
  return os+" · "+browser;
}
export async function recordSync(uid:string,state:SyncState,revision:string|null){
  const {error}=await supabase!.from("vault_devices").upsert({
    user_id:uid,device_id:deviceId(),label:deviceLabel(),state,revision
  },{onConflict:"user_id,device_id"});
  if(error)throw error;
}
export function validateInventory(value:unknown): Inventory {
  const invalid=()=>new Error("Invalid Tim Horton collection data. Choose another backup.");
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length>15000)throw invalid();
  for(const [key,n] of Object.entries(value)){
    let p;
    try{p=JSON.parse(key);}catch{throw invalid();}
    if(key.length>1024||!Array.isArray(p)||![3,4].includes(p.length)||JSON.stringify(p)!==key||
      !p.every(x=>typeof x==="string"&&x.length<=250)||!p[0]||!p[1]||
      (!p[2]&&(!["hide","hide-local"].includes(p[3])||n!==1))||!Number.isSafeInteger(n)||n<=0)throw invalid();
  }
  return value as Inventory;
}
export async function inventoryFor(uid:string){
  const {data,error}=await supabase!.from("tims_inventory").select("entries,revision").eq("user_id",uid).maybeSingle();
  if(error)throw error;
  return {entries:validateInventory(data?.entries??{}),revision:(data?.revision??null) as string|null};
}
export function missingTims(saved:Inventory,current:Inventory){
  const entries=Object.entries(saved).filter(([key])=>!(key in current));
  const cards=entries.filter(([key])=>JSON.parse(key)[2]).length;
  return {cards,settings:entries.length-cards,entries};
}
export async function restoreTims(uid:string,saved:Inventory,includeHidden:boolean,expected:string|null){
  const {entries,revision}=await inventoryFor(uid);
  const changed="Tim Horton Collections changed. Review the backup again.";
  if(revision!==expected)throw Error(changed);
  const items=missingTims(saved,entries).entries.filter(([key])=>includeHidden||JSON.parse(key)[2]);
  if(!items.length)return 0;
  const updated={entries:validateInventory({...entries,...Object.fromEntries(items)}),revision:crypto.randomUUID()};
  const table=supabase!.from("tims_inventory");
  const write=revision===null?table.insert({...updated,user_id:uid}):table.update(updated).eq("user_id",uid).eq("revision",revision);
  const {data,error}=await write.select("revision").maybeSingle();
  if(error||!data)throw Error("Could not save Tim Horton entries. Refresh and review the backup again.");
  return items.length;
}

import type { CardRecord } from "./types";
import { saveCard } from "./storage";
import { supabase } from "./supabase";

export const queueEvent="vault-queue-change";
export const savedEvent="vault-uploaded";
type Entry={owner:string;card:CardRecord};
const storageError="Could not save on this device. Keep the form open and reconnect or free up browser storage.";

export class QueueStorageError extends Error {
  constructor(){super(storageError);}
}

// A blocked upgrade can succeed after the caller has moved on. Close late handles.
function openQueue(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open("shadowfox-pending-cards",1);
    let expired=false;
    const timer=setTimeout(()=>{expired=true;reject(new QueueStorageError())},8000);
    req.onupgradeneeded=()=>req.result.createObjectStore("cards",{keyPath:["owner","card.id"]}).createIndex("owner","owner");
    req.onsuccess=()=>{
      clearTimeout(timer);
      if(expired){req.result.close();return}
      req.result.onversionchange=()=>req.result.close();
      resolve(req.result);
    };
    req.onerror=()=>{clearTimeout(timer);reject(req.error)};
  });
}

// Resolve only on transaction commit, including on browsers with deferred quota checks.
async function transaction<T>(mode:IDBTransactionMode,run:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
  try {
    const db=await openQueue();
    try{
      return await new Promise<T>((resolve,reject)=>{
        const tx=db.transaction("cards",mode);
        const op=run(tx.objectStore("cards"));
        tx.oncomplete=()=>resolve(op.result);
        tx.onabort=()=>reject(tx.error);
      });
    }finally{db.close();}
  }catch{throw new QueueStorageError();}
}
export function disconnected(error:unknown){
  const message=(error as {message?:string})?.message??"";
  return !navigator.onLine || /failed to fetch|networkerror|network request failed|load failed|fetch failed|connection (?:lost|reset)|timed? ?out/i.test(message);
}
export async function enqueue(owner:string,card:CardRecord){
  if(!owner||!card.id||!card.player.trim())throw Error("Sign in and enter the player's name.");
  if(!Number.isSafeInteger(card.quantity)||card.quantity<1||!Number.isFinite(card.estimatedValueCad)||card.estimatedValueCad<0)
    throw Error("Enter a positive whole quantity and a non-negative estimate.");
  await transaction("readwrite",store=>store.put({owner,card}));
  window.dispatchEvent(new Event(queueEvent));
}
export async function pendingKeys(owner:string){
  const read=()=>transaction("readonly",store=>store.index("owner").getAllKeys(owner));
  // Browser storage may be temporarily unavailable during startup or resume.
  try{return await read()}catch{
    await new Promise(resolve=>setTimeout(resolve,750));
    return read();
  }
}
export async function pendingCards(owner:string):Promise<Entry[]>{
  return transaction("readonly",store=>store.index("owner").getAll(owner));
}

async function upload(owner:string){
  const keys=await pendingKeys(owner);
  let uploaded=0;
  try{
    for(const key of keys){
      if(!navigator.onLine)break;
      const entry:Entry|undefined=await transaction("readonly",store=>store.get(key));
      if(!entry||entry.owner!==owner)continue;
      const {card}=entry;
      if(!supabase||(await supabase.auth.getSession()).data.session?.user.id!==owner)break;
      // A previous insert might have committed while its response was lost.
      const existing=await supabase.from("cards").select("id").eq("user_id",owner).eq("id",card.id).maybeSingle();
      if(existing.error)throw existing.error;
      if(!existing.data){
        try{await saveCard(card,{expectedUserId:owner,insertOnly:true});}
        catch(error){
          if(disconnected(error))throw error;
          const check=await supabase.from("cards").select("id").eq("user_id",owner).eq("id",card.id).maybeSingle();
          if(check.error||check.data?.id!==card.id)throw error;
        }
      }else if(existing.data.id!==card.id)throw Error("Unable to confirm the saved card.");
      await transaction("readwrite",store=>store.delete(key));
      uploaded++;
    }
  }finally{
    if(uploaded){
      window.dispatchEvent(new CustomEvent(savedEvent,{detail:owner}));
      try{localStorage.setItem("shadowfox-upload-event",crypto.randomUUID());}catch{}
    }
  }
}
export async function flushCards(owner:string){
  if(navigator.locks)await navigator.locks.request("shadowfox-upload-"+owner,()=>upload(owner));
  else await upload(owner);
}

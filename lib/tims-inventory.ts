import { inventoryReader } from "./inventory-reader";
import { recordSync, type SyncState } from "./vault-sync";
import { supabase } from "./supabase";

// The tracker gets one dedicated message channel. It never supplies the user ID
// or receives a Supabase session. RLS checks the account on every request.
type Request = { id: number; action: "read" | "save"; revision?: string | null; entries?: Record<string, number> };

function createReader(account:string) {
  return inventoryReader(async()=>{
    const {data,error}=await supabase!.from("tims_inventory").select("revision").eq("user_id",account).maybeSingle();
    if(error)throw error;
    return data?.revision ?? null;
  },async()=>{
    const {data,error}=await supabase!.from("tims_inventory").select("revision,entries").eq("user_id",account).maybeSingle();
    if(error)throw error;
    return data ?? {revision:null,entries:{}};
  });
}

async function run(account: string, request: Request, read:ReturnType<typeof createReader>) {
  if (!supabase) throw Error();
  const db = supabase;
  const session = await db.auth.getSession();
  if (session.error || session.data.session?.user.id !== account) throw Error();
  if (request.action === "read") return read();
  const { entries, revision } = request;
  if (request.action !== "save" || !entries || typeof entries !== "object" || Array.isArray(entries)
      || Object.keys(entries).length > 15000 || Object.entries(entries).some(([k,n]) =>
        k.length > 1024 || !k.startsWith("[") || !Number.isSafeInteger(n) || n <= 0)) throw Error();
  const next = { revision: crypto.randomUUID(), entries };
  const table = db.from("tims_inventory");
  const write = revision === null
    ? table.insert({ user_id: account, ...next })
    : table.update(next).eq("user_id", account).eq("revision", revision);
  const { data, error } = await write.select("revision").maybeSingle();
  if (error && error.code !== "23505") throw error;
  if (!data) return { stale: true };
  return { revision: data.revision };
}

export function bindInventory(account: string, port: MessagePort, report?: (state:SyncState|"unreported")=>void) {
  const read=createReader(account);
  let previous="", last=0;
  port.onmessage = async ({ data }) => {
    if(data?.action==="queue"||data?.action==="device"){
      try{
        const key="vault-tims-pending-"+account;
        if(data.state==="synced")localStorage.removeItem(key);
        else localStorage.setItem(key,data.state==="conflict"?"conflict":"pending");
        window.dispatchEvent(new Event("vault-tims-state"));
      }catch{}
      if(data.action==="queue")return;
    }
    if(data?.action==="device" && ["synced","pending","conflict"].includes(data.state)){
      const key=data.state+":"+data.revision;
      if(!report && key===previous && Date.now()-last<75000)return;
      try{
        await recordSync(account,data.state,data.revision??null);
        previous=key;last=Date.now();report?.(data.state);
      }catch{report?.("unreported");}
      return;
    }
    if (!Number.isSafeInteger(data?.id)) return;
    try {
      port.postMessage({ id: data.id, ...await run(account, data, read) });
    } catch {
      port.postMessage({ id: data.id, failed: true });
    }
  };
}

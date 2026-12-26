import {supabase} from "./supabase";
import type {ClientCode} from "./incident-types";
const last=new Map<ClientCode,number>();
export async function notifyFailure(code:ClientCode){
  try{
    if(!supabase||!navigator.onLine||Date.now()-(last.get(code)??0)<60000)return;
    last.set(code,Date.now());
    const {data:{session}}=await supabase.auth.getSession();
    if(!session)return;
    await fetch("/api/incidents",{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"X-Vault-Event":code},
      redirect:"error",signal:AbortSignal.timeout(5000)});
  }catch{} // The reporting path must never trigger another report.
}

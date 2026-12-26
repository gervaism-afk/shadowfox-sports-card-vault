import "server-only";
import {createAdminClient} from "@/lib/supabase/admin";
import {backupWarnings,type Code,type Report} from "./incident-types";

export async function report(code:Code){
  try{
    const {error}=await createAdminClient().rpc("vault_incidents",{operation:"report",category:code}).abortSignal(AbortSignal.timeout(3000));
    if(!error)return true;
  }catch{}
  console.error("Vault monitor could not save event",code);
  return false;
}
export async function watch(code:Code,handler:()=>Promise<Response>){
  const response=await handler();
  if(response.status>=500)await report(code);
  return response;
}
export async function inspect():Promise<Report>{
  const db=createAdminClient();
  const [events,backup,bucket,support]=await Promise.all([
    db.rpc("vault_incidents",{operation:"list"}),
    db.rpc("vault_backup_control",{action:"status"}),
    db.storage.getBucket("card-images"),
    db.rpc("vault_support",{op:"count"})
  ]);
  const problems=backupWarnings(backup.data,Date.now());
  if(support.error)problems.push("Support inbox unavailable.");
  else if(support.data>0)problems.push("Open support requests · "+support.data);
  if(events.error||!Array.isArray(events.data))problems.push("Error log unavailable. Check database connectivity.");
  if(bucket.error||!bucket.data)problems.push("Card photo storage unavailable.");
  else if(bucket.data.public)problems.push("Card photo storage is public. Check access immediately.");
  return {incidents:events.data??[],problems,checked:new Date().toISOString()};
}

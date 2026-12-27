import {inspect} from "@/lib/monitoring";
export const dynamic="force-dynamic";
// Public liveness signal only. All underlying details require verified admin access.
export async function GET(){
  let state="VAULT_UNAVAILABLE";
  try{
    const {incidents,problems}=await inspect();
    state=problems.length||incidents.some(i=>i.code!=="test"&&!i.acknowledged)?"VAULT_ATTENTION":"VAULT_OK";
  }catch{}
  return new Response(state,{status:state==="VAULT_UNAVAILABLE"?503:200,headers:{"Content-Type":"text/plain","Cache-Control":state==="VAULT_UNAVAILABLE"?"no-store":"public, max-age=0, s-maxage=60"}});
}

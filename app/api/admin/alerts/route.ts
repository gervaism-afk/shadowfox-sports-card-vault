import {requireAdminApi} from "@/lib/auth/require-admin-api";
import {createAdminClient} from "@/lib/supabase/admin";
import {inspect,report} from "@/lib/monitoring";
import {labels} from "@/lib/incident-types";

export const dynamic="force-dynamic";
export async function GET(request:Request){
  const auth=await requireAdminApi(request);
  if(!auth.ok)return Response.json({error:"Admin access required."},{status:auth.status});
  return Response.json(await inspect(),{headers:{"Cache-Control":"private, no-store"}});
}
export async function POST(request:Request){
  const auth=await requireAdminApi(request);
  if(!auth.ok)return Response.json({error:"Admin access required."},{status:auth.status});
  const body=await request.json().catch(()=>null);
  if(body?.action==="test"){
    if(await report("test"))return Response.json({ok:true});
  }else if(body?.action==="ack"&&Object.hasOwn(labels,body.code)&&typeof body.observed==="string"){
    const {error}=await createAdminClient().rpc("vault_incidents",{operation:"ack",category:body.code,observed:body.observed});
    if(!error)return Response.json({ok:true});
  }else return Response.json({error:"Unknown alert action."},{status:400});
  return Response.json({error:"Could not update alerts."},{status:503});
}

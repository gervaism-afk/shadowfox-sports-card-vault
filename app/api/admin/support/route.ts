import {requireAdminApi} from "@/lib/auth/require-admin-api";
import {createAdminClient} from "@/lib/supabase/admin";
export const dynamic="force-dynamic";
async function handle(req:Request,close:boolean){
  const auth=await requireAdminApi(req);
  if(!auth.ok)return Response.json({error:"Admin access required."},{status:auth.status});
  const ticket=close?(await req.json().catch(()=>null))?.id:null;
  if(close&&(typeof ticket!=="string"||!/^[a-f0-9-]{36}$/.test(ticket)))return Response.json({error:"Invalid reference."},{status:400});
  const {data,error}=await createAdminClient().rpc("vault_support",{op:close?"close":"list",ticket});
  if(error)return Response.json({error:"Inbox unavailable."},{status:503});
  return Response.json(data,{headers:{"Cache-Control":"private, no-store"}});
}
export async function GET(req:Request){return handle(req,false);}
export async function POST(req:Request){return handle(req,true);}

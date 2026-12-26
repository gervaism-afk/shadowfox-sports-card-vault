import {clientCodes} from "@/lib/incident-types";
import {report} from "@/lib/monitoring";
import {createAdminClient} from "@/lib/supabase/admin";

export async function POST(request:Request){
  const token=request.headers.get("authorization");
  if(!token?.startsWith("Bearer "))return new Response(null,{status:401});
  const code=request.headers.get("x-vault-event");
  if(!code||!clientCodes.some(c=>c===code))return new Response(null,{status:400});
  const {data,error}=await createAdminClient().auth.getUser(token.slice(7));
  if(error||!data.user)return new Response(null,{status:401});
  const ok=await report(clientCodes.find(c=>c===code)!);
  return new Response(null,{status:ok?204:503});
}

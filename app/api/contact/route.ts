import {createHmac} from "node:crypto";
import {createAdminClient} from "@/lib/supabase/admin";
import {validateRequest} from "@/lib/support";

export async function POST(req:Request){
  const fail=(status:number)=>Response.json({ok:false},{status});
  if(!req.headers.get("content-type")?.startsWith("application/json")||Number(req.headers.get("content-length"))>16000)return fail(400);
  const origin=req.headers.get("origin");
  if(origin&&new URL(req.url).origin!==origin)return fail(403);
  const info=validateRequest(await req.json().catch(()=>null));
  if(!info)return fail(400);
  const secret=process.env.CRON_SECRET;
  if(!secret)return fail(503);
  const source=req.headers.get("x-vercel-forwarded-for")||req.headers.get("x-forwarded-for")||"local";
  const source_id=createHmac("sha256",secret).update("support:"+source.split(",")[0].trim()).digest("hex");
  const {data,error}=await createAdminClient().rpc("vault_support",{op:"submit",...info,source_id});
  if(data?.limited)return fail(429);
  if(error||!data?.reference)return fail(503);
  return Response.json({reference:data.reference},{status:201});
}

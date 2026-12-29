import {createHmac} from "node:crypto";
import {after} from "next/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {validAddress} from "@/lib/beta-email";
import {sendReset} from "@/lib/reset-mail";
import {report} from "@/lib/monitoring";

export const maxDuration=45;
export async function POST(req:Request){
  const reply=(status:number)=>Response.json({ok:status===202},{status,headers:{"Cache-Control":"no-store"}});
  if(!req.headers.get("content-type")?.startsWith("application/json")||Number(req.headers.get("content-length"))>2048)return reply(400);
  const origin=req.headers.get("origin");
  if(origin&&origin!==new URL(req.url).origin&&origin!=="https://www.shadowfoxcards.ca")return reply(403);
  const body=await req.json().catch(()=>null);
  const email=typeof body?.email==="string"?body.email.trim().toLowerCase():"";
  if(!validAddress(email))return reply(400);
  const secret=process.env.CRON_SECRET;
  if(!secret)return reply(503);
  const source=req.headers.get("x-vercel-forwarded-for")||req.headers.get("x-forwarded-for")||"local";
  const digest=(s:string)=>createHmac("sha256",secret).update(s).digest("hex");
  const db=createAdminClient();
  const {data,error}=await db.rpc("reserve_vault_reset",{source_hash:digest("ip:"+source.split(",")[0].trim()),recipient_hash:digest("mail:"+email)});
  if(error)return reply(503);
  if(!data)return reply(429);
  // Never reveal account existence or provider timing to the requester.
  after(async()=>{
    try{await sendReset(db,email);}
    catch{console.error("Card Vault reset delivery failed");await report("server");}
  });
  return reply(202);
}

import {requireAdminApi} from "@/lib/auth/require-admin-api";
import {createAdminClient} from "@/lib/supabase/admin";
import {validAddress,validInvitation} from "@/lib/beta-email";
import {deliver,seal,readSender} from "@/lib/beta-delivery";

export const dynamic="force-dynamic";
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});

async function handle(req:Request){
  const auth=await requireAdminApi(req);
  if(!auth.ok)return reply({error:"Administrator access required."},auth.status);
  const db=createAdminClient(auth.user.id);
  async function mail(operation:string,payload:object={}){
    const {data,error}=await db.rpc("beta_mail",{operation,payload});
    if(error||!data)throw Error("Email status unavailable");
    return data;
  }
  try{
    const input=req.method==="GET"?{action:"list"}:await req.json().catch(()=>null);
    if(input?.action==="disconnect"){
      await mail("disconnect");
      return reply({ok:true});
    }
    if(input?.action==="configure"){
      if(!validAddress(input.from)||typeof input.key!=="string"||!/^re_[A-Za-z0-9_-]{12,160}$/.test(input.key))
        return reply({error:"Enter a verified sender address and a Resend sending key."},400);
      await mail("configure",{sealed:seal({from:input.from,key:input.key})});
      return reply({ok:true});
    }
    const {sealed}=await mail("sender");
    const sender=sealed?readSender(sealed):null;
    if(input?.action==="list"){
      return reply({from:sender?.from||"",history:await mail("list")});
    }
    if(input?.action!=="send"||!validInvitation(input))return reply({error:"Check the tester’s name, email and invitation code."},400);
    if(!sender)return reply({error:"Set up a sender before sending invitations."},409);
    const recipient={tester:input.tester.trim(),email:input.email.trim().toLowerCase(),code:input.code};
    const reservation=await mail("reserve",recipient);
    if(reservation.error){
      const errors:Record<string,string>={
        duplicate:"This code or email already has an invitation. Check the history before sending another.",
        mode:"Registration must be set to Invitation only.",
        inactive:"That code is unavailable. Refresh and choose a different code.",
        limit:"Hourly invitation limit reached. Try again later."
      };
      return reply({error:errors[reservation.error]||"Refresh and check this invitation."},409);
    }
    const state=await deliver(sender,recipient,reservation);
    await mail("finish",{code:recipient.code,attempt:reservation.attempt,state});
    if(state==="failed")return reply({error:"The email service rejected this message. Check the sender, key and recipient before retrying."},422);
    if(state==="unknown")return reply({error:"Delivery is unconfirmed. Check your email provider before issuing another invitation."},502);
    return reply({ok:true});
  }catch{
    return reply({error:"Email service unavailable. Refresh and check the invitation status before retrying."},503);
  }
}
export async function GET(req:Request){return handle(req)}
export async function POST(req:Request){return handle(req)}

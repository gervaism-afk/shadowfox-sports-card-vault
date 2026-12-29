import type {SupabaseClient} from "@supabase/supabase-js";
import {readSender} from "./beta-delivery";
import {validAddress} from "./beta-email";

export const resetPage="https://www.shadowfoxcards.ca/reset-password";
export async function recoveryLink(db:SupabaseClient,email:string) {
  const {data,error}=await db.auth.admin.generateLink({type:"recovery",email,options:{redirectTo:resetPage}});
  if(error?.code==="user_not_found"||error?.status===404)return null;
  const token=data?.properties?.hashed_token;
  if(error||!token||data.user?.email?.toLowerCase()!==email.toLowerCase()||data.properties.verification_type!=="recovery")
    throw Error("Recovery unavailable");
  return resetPage+"#recovery="+encodeURIComponent(token);
}
export async function sendReset(db:SupabaseClient,email:string,send=fetch){
  const {data,error}=await db.rpc("beta_mail",{operation:"sender"});
  if(error||!data?.sealed)throw Error("Sender unavailable");
  const sender=readSender(data.sealed);
  if(!validAddress(sender.from))throw Error("Sender unavailable");
  const link=await recoveryLink(db,email);
  if(!link)return false;
  const response=await send("https://api.resend.com/emails",{
    method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000),
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+sender.key},
    body:JSON.stringify({from:"ShadowFox Card Vault <"+sender.from+">",to:[email],
      subject:"Reset your Card Vault password",
      text:"Use this private link to reset your Card Vault password. Open it once and do not forward it.\n\n"+link+"\n\nIf you did not request this, ignore this email.",
      html:`<div style="font:16px/1.6 Arial,sans-serif;max-width:480px;margin:auto;color:#20201f">
      <div style="background:#141412;padding:18px;text-align:center"><img width="84" height="84" src="https://www.shadowfoxcards.ca/icons/shadowfox-192.png" alt="ShadowFox"></div>
      <h2>Reset your Card Vault password</h2><p>Use this private, single-use link to choose a new password.</p>
      <p><a style="display:inline-block;padding:12px 20px;background:#141412;color:#fff;border-radius:8px;text-decoration:none" href="${link}">Reset password</a></p>
      <p>Don’t forward this message. If you didn’t request a reset, ignore this email. Your password will stay the same.</p></div>`})
  });
  if(!response.ok||!(await response.json())?.id)throw Error("Delivery unavailable");
  return true;
}

import {createCipheriv, createDecipheriv, randomBytes} from "node:crypto";
import {invitationHtml,invitationSubject,invitationText} from "./beta-email";

export type Sender = {from:string;key:string};
function secret(){
  const key=Buffer.from(process.env.BETA_SENDER_ENCRYPTION_KEY||"","base64");
  if(key.length!==32)throw Error("Missing email configuration");
  return key;
}
export function seal(sender:Sender){
  const iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",secret(),iv);
  const message=Buffer.concat([cipher.update(JSON.stringify(sender),"utf8"),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),message]).toString("base64");
}
export function readSender(value:string):Sender{
  const raw=Buffer.from(value,"base64");
  const decipher=createDecipheriv("aes-256-gcm",secret(),raw.subarray(0,12));
  decipher.setAuthTag(raw.subarray(12,28));
  return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)),decipher.final()]).toString("utf8"));
}

export async function deliver(sender:Sender,recipient:{tester:string;email:string;code:string},reservation:{expires:string;attempt:string},send=fetch){
  try{
    const response=await send("https://api.resend.com/emails",{
      method:"POST", redirect:"error", cache:"no-store", signal:AbortSignal.timeout(12000),
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+sender.key,"Idempotency-Key":"vault-invite/"+reservation.attempt},
      body:JSON.stringify({from:"ShadowFox Card Vault <"+sender.from+">",to:[recipient.email],
        subject:invitationSubject,html:invitationHtml(recipient.tester,recipient.code,reservation.expires),
        text:invitationText(recipient.tester,recipient.code,reservation.expires)})
    });
    if(response.ok && (await response.json())?.id)return "sent";
    if(response.status>=400 && response.status<500 && ![408,409].includes(response.status))return "failed";
  }catch{}
  // A timeout is ambiguous. Never silently send a second copy.
  return "unknown";
}

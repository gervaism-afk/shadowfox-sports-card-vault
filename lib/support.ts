export const topics={account:"Account and sign-in",collection:"Cards and collections",technical:"Something isn’t working",privacy:"Privacy, access or deletion",other:"Other question"};
export type Ticket={id:string;topic:keyof typeof topics;email:string;message:string;received:string};
export function validateRequest(value:unknown){
  if(!value||typeof value!=="object")return null;
  const {topic,email,message,website}=value as Record<string,unknown>;
  if(website||typeof topic!=="string"||!Object.hasOwn(topics,topic)||typeof email!=="string"||typeof message!=="string")return null;
  const reply=email.trim(),body=message.trim();
  if(reply.length>254||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(reply)||body.length<10||body.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(reply+body))return null;
  return {subject:topic,reply,body};
}

import {test} from "node:test";
import assert from "node:assert/strict";
import {seal} from "../lib/beta-delivery";
import {sendReset,recoveryLink} from "../lib/reset-mail";
import {randomBytes} from "node:crypto";

test("provider sends to the matching account only, using a private link on the vault domain",async()=>{
  process.env.BETA_SENDER_ENCRYPTION_KEY=randomBytes(32).toString("base64");
  const sealed=seal({from:"mail@example.test",key:"fixture"});
  const email="person@example.test",token="d".repeat(64);
  const db:any={rpc:async()=>({data:{sealed}}),auth:{admin:{generateLink:async()=>({
    data:{user:{email},properties:{hashed_token:token,verification_type:"recovery"}}
  })}}};
  let sends=0;
  const send=async(url:any,opts:any)=>{
    assert.equal(url,"https://api.resend.com/emails");
    const msg=JSON.parse(opts.body);
    assert.deepEqual(msg.to,[email]);
    assert.ok(msg.html.includes("https://www.shadowfoxcards.ca/reset-password#recovery="+token));
    assert.ok(msg.text.includes("#recovery="+token));
    sends++;
    return Response.json({id:"fixture"});
  };
  assert.equal(await sendReset(db,email,send),true);
  await assert.rejects(sendReset(db,email,async()=>new Response("",{status:503})),/Delivery unavailable/);
  await assert.rejects(recoveryLink(db,"different@example.test"),/Recovery unavailable/);
  db.auth.admin.generateLink=async()=>({error:{code:"user_not_found"}});
  assert.equal(await sendReset(db,"missing@example.test",send),false);
  assert.equal(sends,1);
});

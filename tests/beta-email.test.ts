import test from "node:test";
import assert from "node:assert/strict";
import {deliver,readSender,seal} from "../lib/beta-delivery";
import {validInvitation} from "../lib/beta-email";

const sender={from:"invites@example.test",key:"re_test_fixture_only"};
const recipient={tester:"André Smith",email:"person@example.test",code:"a".repeat(32)};
const reservation={expires:"2027-01-10T00:00:00Z",attempt:"fixture"};

test("the server accepts one address and keeps the sender key out of storage plaintext",()=>{
  process.env.BETA_SENDER_ENCRYPTION_KEY=Buffer.alloc(32,1).toString("base64");
  const value=seal(sender);
  assert(!value.includes(sender.key));
  assert.deepEqual(readSender(value),sender);
  assert(validInvitation(recipient));
  assert(!validInvitation({...recipient,email:"a@example.org,b@example.org"}));
  assert(!validInvitation({...recipient,tester:"Name\r\nBCC: test"}));
  assert(!validInvitation({...recipient,code:"?wrong"}));
});

test("invitations use the private link, fixed recipient and per-attempt idempotency",async()=>{
  const state=await deliver(sender,recipient,reservation,async(url,options)=>{
    assert.equal(url,"https://api.resend.com/emails");
    assert.equal(new Headers(options?.headers).get("Idempotency-Key"),"vault-invite/fixture");
    const body=JSON.parse(String(options?.body));
    assert.deepEqual(body.to,[recipient.email]);
    assert(body.text.includes("https://www.shadowfoxcards.ca/login#invite="+recipient.code));
    assert(body.text.includes(recipient.tester));
    assert(!body.text.includes(sender.key));
    return Response.json({id:"fixture"});
  });
  assert.equal(state,"sent");
  assert.equal(await deliver(sender,recipient,reservation,async()=>new Response("",{status:403})),"failed");
  assert.equal(await deliver(sender,recipient,reservation,async()=>{throw Error("timeout")}),"unknown");
});

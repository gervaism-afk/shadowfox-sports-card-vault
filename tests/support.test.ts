import test from "node:test";
import assert from "node:assert/strict";
import {validateRequest} from "../lib/support";
test("contact requests validate topic, email, message length and spam field",()=>{
 const input={email:"test@example.test",topic:"account",message:"Please help with my account."};
 assert.ok(validateRequest(input));
 for(const invalid of [{email:"bad"},{email:"x@example.test\r\nbcc:a@example.test"},{topic:"toString"},{message:"short"},{message:"x".repeat(2001)},{website:"spam"}])
   assert.equal(validateRequest({...input,...invalid}),null);
});

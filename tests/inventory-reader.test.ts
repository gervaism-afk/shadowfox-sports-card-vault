import {test} from "node:test";
import assert from "node:assert/strict";
import {inventoryReader} from "../lib/inventory-reader";

test("unchanged polls only check revision, failures never report stale success",async()=>{
  let full=0,checks=0,revision:string|null="a",offline=false;
  const read=inventoryReader(async()=>{
    checks++;
    if(offline) throw Error("offline");
    return revision;
  },async()=>({revision,entries:{card:++full}}));
  for(let i=0;i<300;i++)assert.equal((await read()).entries.card,1);
  assert.deepEqual([full,checks],[1,299]);
  offline=true;
  await assert.rejects(read(),/offline/);
  offline=false;
  revision="b";
  assert.equal((await read()).entries.card,2);
  const other=inventoryReader(async()=>revision,async()=>({revision,entries:{other:3}}));
  assert.deepEqual((await other()).entries,{other:3});
  revision=null;
  assert.deepEqual((await read()).entries,{});
  revision="c";
  assert.equal((await read()).entries.card,3);
});

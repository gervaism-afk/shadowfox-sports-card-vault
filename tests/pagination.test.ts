import test from "node:test";
import assert from "node:assert/strict";
import {fetchAllRows} from "../lib/pagination";

test("large collections fit in eleven requests with the normal 1000-row cap",async()=>{
  const source=Array.from({length:10050},(_,id)=>String(id));
  let calls=0;
  const rows=await fetchAllRows<string>(async(from,to)=>{
    calls++;return {data:source.slice(from,to+1),count:source.length,error:null};
  },x=>x);
  assert.deepEqual(rows,source);
  assert.equal(calls,11);
});

test("retry when a phone inserts a card mid-read or a page boundary repeats",async()=>{
  for(const repeated of [true,false]){
    let attempts=0;
    const rows=await fetchAllRows<string>(async(from)=>{
      if(!from)attempts++;
      if(attempts===1)return {data:from?["b","c"]:["a","b"],count:from&&!repeated?5:4,error:null};
      return {data:from?["b","c","d"]:["new","a"],count:5,error:null};
    },x=>x);
    assert.equal(attempts,2);
    assert.deepEqual(rows,["new","a","b","c","d"]);
  }
});
test("bounded failure on truncated, repeated or inconsistent ranges",async()=>{
  for(const second of [[],["a"],["b","c"]]){
    let calls=0;
    await assert.rejects(fetchAllRows<string>(async from=>{
      calls++;return {data:from?second:["a"],count:2,error:null};
    },x=>x),/retry/);
    assert.equal(calls,4);
  }
});

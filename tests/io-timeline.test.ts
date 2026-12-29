import {test} from "node:test";
import assert from "node:assert/strict";
import {timeline} from "../lib/io-timeline";
const sample=(n:number,minute:number)=>({
  sampled_at:new Date(Date.UTC(2026,11,29,4,minute)).toISOString(),
  epoch:"a",jobs:[],counters:{"Postgres I/O":[n,2*n,0,0,0,0],Beta:[n,n,0,n,0,0]}
});
test("shows differences and overlapping jobs, not lifetime counts",()=>{
  const job={name:"Disaster recovery",start:"2026-12-29T04:01:00Z",end:null,state:"running"};
  const [row]=timeline([{...sample(120,5),jobs:[job]},sample(110,0)]);
  assert.equal(row.io?.writeBytes,20);
  assert.equal(row.features[0].calls,10);
  assert.deepEqual(row.jobs,[job]);
  assert.deepEqual(row.warnings,[]);
  assert.deepEqual(timeline([sample(10,0)]),[]);
});
test("marks gaps, evictions and counter resets without negative values",()=>{
  const [row]=timeline([{...sample(2,15),epoch:"b"},sample(90,0)]);
  assert.equal(row.io,null);
  assert.deepEqual(row.features,[]);
  assert.equal(row.warnings.length,3);
  assert.deepEqual(timeline([sample(2,5),sample(2,0)])[0].features,[]);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {assess} from "../lib/beta-readiness";
const d={started:"2026-12-29T00:00:00Z",checked:"2027-01-12T00:00:00Z",backup:"2027-01-11T12:00:00Z",
 roster:Array(5).fill({cards:1,scans:1}),bugs:0,readiness:{visitors:5,returning:3,tims:2,reported:2,resolved:1,openBugs:0,alerts:0}};
test("14 complete days and all eight checks are needed for manual review",()=>{
 const result=assess(d,"Healthy",5);
 assert.equal(result.score,100);assert.equal(result.state,"Ready for review");
 assert.equal(assess({...d,checked:"2027-01-11T23:59:59Z"},"Healthy",5).state,"Testing");
 assert.equal(assess({...d,started:null},"Healthy",5).end,null);
 assert.equal(assess(d,"Healthy",5,true).state,"Waiting for data");
});
test("health, bug and backup blockers override score",()=>{
 for(const data of [{...d,bugs:1},{...d,backup:null},{...d,backup:"2027-01-10T12:00:00Z"},{...d,readiness:{...d.readiness,alerts:1}}]){
   assert.equal(assess(data,"Healthy",5).state,"Needs attention");
 }
 assert.equal(assess(d,"Unavailable",5).state,"Needs attention");
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {backupWarnings,openCount} from "../lib/incident-types";
test("monitor flags stale, failed, stalled and near-capacity backups",()=>{
 const now=Date.now();
 const good={started:new Date(now-3600000).toISOString(),bytes:500000000};
 assert.deepEqual(backupWarnings({good},now),[]);
 assert.equal(backupWarnings(null,now).length,1);
 assert.equal(backupWarnings({good},now+36*3600000).length,1);
 for(const state of ["failed","running"])assert.equal(backupWarnings({good,latest:{started:good.started,state}},now).length,1);
 assert.equal(backupWarnings({good:{...good,bytes:810000000}},now).length,1);
});
test("open counts include ongoing warnings but exclude acknowledged events",()=>{
 const now=new Date().toISOString();
 const item={code:"server" as const,first_seen:now,last_seen:now,occurrences:4,acknowledged:null};
 assert.equal(openCount({problems:["Unavailable"],checked:now,incidents:[item,{...item,code:"test",acknowledged:now}]}),2);
});

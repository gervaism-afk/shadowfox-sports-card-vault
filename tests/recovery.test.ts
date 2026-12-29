import {test} from "node:test";
import assert from "node:assert/strict";
import {backup,decode,requiredTables,legacyTables,hash,type Store} from "../lib/vault-recovery";
import {gzipSync} from "node:zlib";
test("legacy snapshots are readable but cannot pass as expanded backups",()=>{
  const tables=Object.fromEntries(legacyTables.map(t=>[t,[]]));
  const check=(format:number)=>{
    const bytes=gzipSync(JSON.stringify({format,database:{tables,photos:[]},files:{}}));
    return decode(bytes,"snapshot-"+hash(bytes)+".json.gz");
  };
  assert.equal(check(1).format,1);
  assert.throws(()=>check(2),/Incomplete/);
});
test("restore, reuse, version changes, retention and corruption detection",async()=>{
  const data=new Map<string,Buffer>();
  const store:Store={
    inventory:async()=>Array.from(data,([pathname,b])=>({pathname,size:b.length,uploadedAt:new Date(0)})),
    read:async p=>data.get(p)!,
    write:async(p,b)=>{assert.ok(!data.has(p));data.set(p,b);},
    remove:async paths=>{for(const p of paths)data.delete(p);}
  };
  const tables=Object.fromEntries(requiredTables.map(t=>[t,[{id:1}]]));
  let n=0,copies=0;
  let exports=0;
  const run=async(version="1",verified=version)=>{
    const raw=JSON.stringify({at:new Date(86400000*(++n)),tables,accounts:[],photos:[{name:"a/front/test",version,size:3,etag:"tag"}]});
    await backup(store,async()=>{exports++;return raw;},async()=>{copies++;return Buffer.from("abc");},()=>{},async()=>[{name:"a/front/test",version:verified,etag:"tag"}]);
  };
  await run();await run();
  assert.equal(exports,2);
  await assert.rejects(run("1","changed"),/Photo changed/);
  assert.equal(copies,1);
  const [photo,path]=[...data.keys()];
  assert.deepEqual(decode(data.get(path)!,path).database.tables,tables);
  assert.throws(()=>decode(Buffer.from("bad"),path));
  await run("2");
  assert.ok(data.has(photo));
  for(let i=0;i<6;i++)await run("2");
  assert.ok(!data.has(photo));
  assert.equal(data.size,8);
  const read=store.read;
  store.read=async p=>p.includes("/photos/")?Buffer.from("xyz"):read(p);
  await assert.rejects(run("3"),/Photo copy failed/);
  assert.equal([...data.keys()].filter(p=>p.includes("/snapshots/")).length,7);
});

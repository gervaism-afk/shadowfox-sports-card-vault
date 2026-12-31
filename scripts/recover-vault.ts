// Offline recovery drill. No live database credentials or writes.
import {get,list} from "@vercel/blob";
import {PGlite} from "@electric-sql/pglite";
import {mkdir,writeFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {resolve,join} from "node:path";
import {decode,hash,key,prefix,requiredTables,legacyTables} from "../lib/vault-recovery";

async function read(path:string){
  const r=await get(path,{access:"private",useCache:false});
  if(r?.statusCode!==200)throw Error("Backup object unavailable");
  return Buffer.from(await new Response(r.stream).arrayBuffer());
}
async function main(){
  const [day,dir]=process.argv.slice(2);
  if(!/^\d{4}-\d\d-\d\d$/.test(day)||!dir)throw Error("Supply UTC date YYYY-MM-DD and a new private directory");
  const folder=resolve(dir);
  const {blobs}=await list({prefix:prefix+"snapshots/"+day+"-"});
  const path=blobs.sort((a,b)=>+b.uploadedAt-+a.uploadedAt)[0]?.pathname;
  if(!path)throw Error("No snapshot for that date");
  const packed=await read(path);
  const {database,files,format}=decode(packed,path);
  const tables=format===1?legacyTables:[...requiredTables,...["beta_periods","beta_scans","beta_usage"].filter(t=>Array.isArray(database.tables[t]))];
  if(format===1)console.warn("Legacy archive: beta, support and incident records not guaranteed.");
  await mkdir(folder,{mode:0o700});
  const save=(name:string,b:Buffer|string)=>writeFile(join(folder,name),b,{flag:"wx",mode:0o600});
  await save("archive.json.gz",packed);
  const db=new PGlite();
  try{
    await db.exec("create table recovered (source text, record jsonb)");
    await db.query("insert into recovered select key, jsonb_array_elements(value) from jsonb_each($1::jsonb->'database'->'tables')",[gunzipSync(packed).toString()]);
    for(const t of tables){
      const q=await db.query<{n:number}>("select count(*)::int n from recovered where source=$1",[t]);
      if(q.rows[0].n!==database.tables[t].length)throw Error("Row count mismatch");
    }
    for(const p of database.photos){
      const k=key(p), bytes=await read(k);
      if(bytes.length!==p.size||hash(bytes)!==files[k].digest)throw Error("Photo integrity failure");
      await save(k.split("/").pop()!,bytes);
    }
    await save("VERIFIED.txt",path+"\n"+database.at);
    console.log("Isolated row import and photo extraction verified",tables.length,database.photos.length);
  }finally{await db.close();}
}
main().catch(()=>{console.error("Recovery incomplete. Check date, credentials, empty destination and archive integrity.");process.exitCode=1;});

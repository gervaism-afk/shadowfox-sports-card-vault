// Read-only private archive drill. Local in-memory PostgreSQL, no network writes.
import {get,list} from "@vercel/blob";
import {PGlite} from "@electric-sql/pglite";
import {readFileSync,readdirSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {decode,hash,key,prefix,requiredTables,internalTables,legacyTables} from "../lib/vault-recovery";
import sharp from "sharp";
import assert from "node:assert/strict";

let stage="archive";
const read=(path:string)=>readFileSync(path,"utf8").replaceAll("\r","");
async function fetchCopy(path:string){
  const r=await get(path,{access:"private",useCache:false});
  if(r?.statusCode!==200)throw Error("unavailable");
  return Buffer.from(await new Response(r.stream).arrayBuffer());
}
async function main(){
  const day=process.argv[2];
  assert.match(day,/^\d{4}-\d\d-\d\d$/);
  const {blobs}=await list({prefix:prefix+"snapshots/"+day+"-"});
  const path=blobs.sort((a,b)=>+b.uploadedAt-+a.uploadedAt)[0]?.pathname;
  assert.ok(path);
  const packed=await fetchCopy(path);
  const {database,files,format}=decode(packed,path);
  const enrollment=["beta_periods","beta_scans","beta_usage"].filter(t=>Array.isArray(database.tables[t]));
  const tables=format===1?legacyTables:[...requiredTables,...enrollment];
  const db=new PGlite();
  const exec=(sql:string)=>db.exec(sql);
  const query=async(sql:string,args:unknown[]=[])=>(await db.query<any>(sql,args)).rows;
  try{
    stage="schema";
    // Same hosted-service stand-ins as the security suite. No production auth, timers or outbound hooks.
    await exec("set timezone='UTC';"+read("tests/security.mjs").split("await db.exec(`")[1].split("`);")[0]);
    await exec(read("supabase/schema.sql").replace("create extension if not exists pgcrypto;",""));
    await exec("alter table auth.users add column email_confirmed_at timestamptz; alter table storage.objects add column version text,add column metadata jsonb; grant select on storage.objects to authenticated;create schema cron;create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;");
    for(const file of readdirSync("supabase/migrations").sort()){
      if(!file.endsWith(".sql")||file.startsWith("202603")||file.includes("improve_card_storage")||file.includes("io_timeline")||
        (file>"20261229045000_expand_recovery.sql" && !["20261229090000_beta_command.sql","20261229185000_existing_beta_users.sql","20261229200000_beta_welcome.sql","20261229203000_beta_welcome_seen.sql","20261231201000_beta_readiness.sql","20270101012000_beta_checklist.sql","20270101013000_distinguish_queue_storage.sql"].includes(file)))continue;
      stage=file;
      await exec(read("supabase/migrations/"+file).replace("create extension if not exists pg_cron;",""));
    }
    stage="account import";
    await exec("create temp table source_snapshot(data jsonb);alter table auth.users disable trigger user;delete from public.site_content;delete from vault_internal.beta_settings;");
    await db.query("insert into source_snapshot select $1::jsonb->'database'",[gunzipSync(packed).toString()]);
    await exec("insert into auth.users(id,email,email_confirmed_at) select id,email,confirmed from source_snapshot, jsonb_to_recordset(data->'accounts') as a(id uuid,email text,confirmed timestamptz);alter table auth.users enable trigger user;");
    const counts:Record<string,number>={};
    for(const t of tables){
      stage="restore "+t;
      const dest=(internalTables.includes(t)||enrollment.includes(t)?"vault_internal.":"public.")+t;
      await exec("alter table "+dest+" disable trigger user");
      const [{cols}]=await query("select string_agg(quote_ident(attname),',') cols from pg_attribute where attrelid=$1::regclass and attnum>0 and not attisdropped and attgenerated=''",[dest]);
      await exec("insert into "+dest+" ("+cols+") overriding system value select "+cols+" from jsonb_populate_recordset(null::"+dest+",(select data->'tables'->'"+t+"' from source_snapshot))");
      // Allow deferred foreign keys to finish checking before changing trigger state.
      await exec("alter table "+dest+" enable trigger user");
    }
    for(const t of tables){
      stage="compare "+t;
      const dest=(internalTables.includes(t)||enrollment.includes(t)?"vault_internal.":"public.")+t;
      const [row]=await query("select count(*)::int n from "+dest);
      assert.equal(row.n,database.tables[t].length);
      const extra=await query("select distinct k from source_snapshot,jsonb_array_elements(data->'tables'->$1::text) v,jsonb_object_keys(v) k except select attname from pg_attribute where attrelid=$2::regclass and attnum>0 and not attisdropped",[t,dest]);
      if(extra.length)console.log("Missing columns",extra.map(r=>r.k).filter(k=>/^[a-z_]+$/.test(k)));
      assert.equal(extra.length,0);
      const different=await query("select * from "+dest+" except all select * from jsonb_populate_recordset(null::"+dest+",(select data->'tables'->$1::text from source_snapshot))",[t]);
      assert.equal(different.length,0);
      counts[t]=row.n;
    }
    stage="photo links";
    await exec("insert into storage.objects(bucket_id,name,version) select 'card-images',p->>'name',p->>'version' from source_snapshot, jsonb_array_elements(data->'photos') p");
    const refs=new Set<string>(), names=new Set(database.photos.map(p=>p.name));
    const owners=(await query("select id from auth.users")).map(r=>r.id);
    assert.equal(owners.length,database.accounts.length);
    assert.equal((await query("select id,email,email_confirmed_at from auth.users except all select id,email,confirmed from source_snapshot,jsonb_to_recordset(data->'accounts') as a(id uuid,email text,confirmed timestamptz)")).length,0);
    assert.ok(owners.length>=2);
    for(const p of database.photos)assert.ok(owners.includes(p.name.split('/')[0]));
    for(const row of await query("select user_id,unnest(array[front_image_url,back_image_url]) url from cards")){
      if(!row.url)continue;
      const name=decodeURIComponent(row.url.split('/card-images/').pop().split('?')[0]);
      assert.ok(name.startsWith(row.user_id+"/")&&names.has(name));
      refs.add(name);
    }
    const [totals]=await query("select sum(quantity)::int copies from cards");
    const [visibility]=await query("select count(*) filter(where key::jsonb->>1=chr(31)||'home-collection')::int collections,count(*) filter(where key::jsonb->>1<>chr(31)||'home-collection')::int subsets from tims_inventory,lateral jsonb_each(entries) where key::jsonb->>-1='hide'");
    console.log("Hidden settings",visibility);
    const [tims]=await query("select count(*) filter(where key::jsonb->>-1 <> 'hide')::int cards,sum(value::text::int) filter(where key::jsonb->>-1 <> 'hide')::int copies,count(*) filter(where key::jsonb->>-1='hide')::int hidden from tims_inventory,lateral jsonb_each(entries)");
    stage="isolation";
    const protectedTables=["cards","tims_inventory","vault_recovery","vault_devices","card_history","storage.objects"];
    for(const id of owners){
      for(const t of protectedTables){
        stage="isolation "+t;
        const owner=t==="storage.objects"?"split_part(name,'/',1)":"user_id::text";
        const [expected]=await query("select count(*)::int n from "+t+" where "+owner+"=$1",[id]);
        await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
        await exec("set role authenticated");
        const [visible]=await query("select count(*)::int n,count(*) filter(where "+owner+" is distinct from $1)::int foreign_count from "+t,[id]);
        assert.equal(visible.foreign_count,0);
        assert.equal(visible.n,expected.n);
        if(t==="cards"||t==="tims_inventory"){
          const field=t==="cards"?"quantity":"entries";
          const changed=await query("update "+t+" set "+field+"="+field+" where user_id<>$1 returning 1",[id]);
          assert.equal(changed.length,0);
        }
        await exec("reset role");
      }
    }
    stage="photo verification";
    console.log(JSON.stringify({format,at:database.at,counts,accounts:owners.length,checks:owners.length*protectedTables.length,totals,tims,linked:refs.size,stored:names.size}));
    if(process.argv.includes("--rows-only"))return;
    let verified=0,bytes=0;
    const queue=database.photos.slice();
    async function worker(){
      while(queue.length){
        const p=queue.pop()!,k=key(p);
        const image=await fetchCopy(k);
        assert.equal(image.length,p.size);
        assert.equal(hash(image),files[k].digest);
        await sharp(image,{failOn:"error"}).resize(32,32).raw().toBuffer();
        bytes+=image.length;
        if(++verified%50===0)console.log("Checked",verified);
      }
    }
    await Promise.all(Array.from({length:4},worker));
    assert.equal(verified,database.photos.length);
    console.log("VERIFIED",verified,bytes);
  }finally{await db.close();}
}
main().catch(e=>{console.error("Drill failed at",stage,String(e.code||e.name).slice(0,20));process.exitCode=1;});

import {watch} from "@/lib/monitoring";
import {randomUUID} from "node:crypto";
import {get,list,put,del} from "@vercel/blob";
import {requireAdminApi} from "@/lib/auth/require-admin-api";
import {createAdminClient} from "@/lib/supabase/admin";
import {backup,prefix,type Store} from "@/lib/vault-recovery";

export const dynamic="force-dynamic";
export const maxDuration=300;
const store:Store={
  async inventory(){
    const items=[];
    let cursor:string|undefined;
    do{
      const page=await list({prefix,cursor,limit:1000});
      items.push(...page.blobs);
      cursor=page.hasMore?page.cursor:undefined;
    }while(cursor);
    return items;
  },
  async read(path){
    const result=await get(path,{access:"private",useCache:false});
    if(result?.statusCode!==200)throw Error("Read failed");
    return Buffer.from(await new Response(result.stream).arrayBuffer());
  },
  async write(path,bytes){
    await put(path,bytes,{access:"private",addRandomSuffix:false,allowOverwrite:false,contentType:"application/octet-stream"});
  },
  async remove(paths){
    for(let i=0;i<paths.length;i+=100)await del(paths.slice(i,i+100));
  }
};
async function run(){
  if(process.env.VERCEL_ENV!=="production"||!process.env.BLOB_READ_WRITE_TOKEN)
    return Response.json({error:"Production storage unavailable."},{status:503});
  const db=createAdminClient(),run_id=randomUUID();
  let phase="start";
  async function control(action:string,extra={}){
    const {data,error}=await db.rpc("vault_backup_control",{action,run_id,phase,...extra});
    if(error)throw Error("Status failed");
    return data;
  }
  let started=false;
  try{
    started=await control("start");
    if(!started)return Response.json({message:"A backup is running or already completed today."});
    const counts=await backup(store,async()=>{
      const {data,error}=await db.rpc("vault_backup_export");
      if(error||typeof data!=="string")throw Error("Snapshot failed");
      return data;
    },async photo=>{
      const {data,error}=await db.storage.from("card-images").download(photo.name,{}, {cache:"no-store"});
      if(error||!data)throw Error("Image failed");
      return Buffer.from(await data.arrayBuffer());
    },value=>{phase=value;},async()=>{
      const {data,error}=await db.rpc("vault_backup_photo_versions");
      if(error||!Array.isArray(data))throw Error("Photo verification failed");
      return data;
    });
    phase="verified";
    await control("complete",counts);
    console.info("Recovery complete",counts);
    return Response.json({message:"Backup verified."});
  }catch(e){
    if(started)await control("failed").catch(()=>{});
    console.error("Vault recovery failed",phase,e instanceof Error?e.name:"unknown");
    return Response.json({error:"Backup failed during "+phase+". Check system status."},{status:500});
  }
}
export async function GET(request:Request){
  if(!process.env.CRON_SECRET||request.headers.get("authorization")!=="Bearer "+process.env.CRON_SECRET)
    return Response.json({error:"Unauthorized"},{status:401});
  return watch("backup",run);
}
export async function POST(request:Request){
  const auth=await requireAdminApi(request);
  if(!auth.ok)return Response.json({error:auth.error},{status:auth.status});
  return watch("backup",run);
}

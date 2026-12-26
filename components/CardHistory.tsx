"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";
import styles from "./CardHistory.module.css";

type Action="deleted"|"edited"|"tims";
type Entry={id:string;action:Action;title:string;happened_at:string};
type Values=Record<string,unknown>;
type Detail=Entry&{previous:Values;following:Values|null};
const pageSize=8;
function label(key:string,tims:boolean){
  if(!tims)return key.replaceAll("_"," ");
  try{
    const [season,set,num,variant]=JSON.parse(key);
    return [season,set==="\u001fhome-collection"?"Collection visibility":set,num&&"#"+num,num&&variant].filter(Boolean).join(" · ");
  }catch{return key;}
}
function describe(value:unknown,key:string,tims:boolean){
  if(tims){
    try{if(JSON.parse(key)[2]==="")return value?"Hidden":"Visible";}catch{}
    return String(value??0)+" owned";
  }
  if(key.endsWith("_image_url"))return value?"Photo saved":"No photo";
  if(key==="price_evidence")return value?"Recorded":"None";
  if(typeof value==="boolean")return value?"Yes":"No";
  return String(value??"")||"—";
}
function Preview({item}:{item:Detail}){
  const deleted=item.action==="deleted",tims=item.action==="tims";
  const fields=Object.keys(item.previous).filter(k=>!["id","user_id","created_at","updated_at"].includes(k)&&
    (deleted?!!item.previous[k]:JSON.stringify(item.previous[k])!==JSON.stringify(item.following?.[k])));
  return <div className={styles.preview}>
    <strong>{item.title}</strong>
    <p>{deleted?"Recover this card and its original photos. Existing binder and transaction links will be reconnected where possible.":"Review what will change. If newer edits conflict, the Vault will stop the undo."}</p>
    <dl>{fields.map(k=><div key={k}>
      <dt>{label(k,tims)}</dt>
      <dd>{!deleted&&<>{describe(item.following?.[k],k,tims)} → </>}<strong>{describe(item.previous[k],k,tims)}</strong></dd>
    </div>)}</dl>
  </div>;
}
export default function CardHistory({uid}:{uid:string}){
  const [action,setAction]=useState<Action>("deleted");
  const [page,setPage]=useState(0),[refresh,setRefresh]=useState(0);
  const [items,setItems]=useState<Entry[]>([]),[selected,setSelected]=useState<Detail|null>(null);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  useEffect(()=>{
    let active=true;
    setLoading(true);setItems([]);setError("");setSelected(null);
    void (async()=>{
      const {data,error}=await supabase!.from("card_history").select("id,action,title,happened_at")
        .eq("user_id",uid).eq("action",action).is("restored_at",null)
        .order("happened_at",{ascending:false}).order("id").range(page*pageSize,(page+1)*pageSize);
      if(!active)return;
      if(error)setError("Could not load history. Reconnect and refresh.");
      else setItems(data);
      setLoading(false);
    })();
    return ()=>{active=false;};
  },[uid,action,page,refresh]);
  async function review(entry:Entry){
    setBusy(true);setNotice("");setError("");
    try{
      const {data,error}=await supabase!.from("card_history").select("*").eq("user_id",uid).eq("id",entry.id).is("restored_at",null).single();
      if(error||!data)throw Error();
      setSelected(data);
    }catch{setError("This item could not be opened. Refresh history and try again.");}
    finally{setBusy(false);}
  }
  async function undo(){
    if(!selected||busy)return;
    setBusy(true);setError("");
    try{
      if((await supabase!.auth.getSession()).data.session?.user.id!==uid)throw Error("Sign in again to continue.");
      const {error}=await supabase!.rpc("undo_card_change",{change_id:selected.id});
      if(error)throw Error(error.code==="P0001"?error.message:"Could not confirm the restore. Refresh history and check your collection.");
      setSelected(null);setPage(0);setRefresh(v=>v+1);
      setNotice(action==="deleted"?"Card recovered.":"Change undone.");
    }catch(e){setError(e instanceof Error?e.message:"Could not confirm the restore.");}
    finally{setBusy(false);}
  }
  return <section id="history" className={"panel "+styles.history}>
    <header><h2>Recently deleted &amp; edit history</h2>
      <button className="btn ghost" disabled={busy||loading} onClick={()=>{setRefresh(v=>v+1);setNotice("");}}>Refresh history</button>
    </header>
    <p className="helperText">Recover cards or undo saved changes for 30 days. History starts when protection was enabled. Offline changes appear after sync.</p>
    <div className="buttonRow">{(["deleted","edited","tims"] as const).map((a,i)=>
      <button key={a} disabled={busy} aria-pressed={action===a} className={"btn "+(action===a?"primary":"ghost")} onClick={()=>{setAction(a);setPage(0);setSelected(null);setNotice("");setError("");}}>
        {["Recently deleted","Card edits","Tim Horton changes"][i]}</button>)}</div>
    {notice&&<p role="status">{notice} <a className="vaultTextLink" href={action==="tims"?"/tim-hortons":"/collection"}>View collection</a></p>}
    {error&&<p role="alert">{error}</p>}
    {selected?<><Preview item={selected}/><div className="buttonRow">
      <button className="btn ghost" disabled={busy} onClick={()=>{setSelected(null);setError("");}}>Cancel</button>
      <button className="btn primary" disabled={busy} onClick={undo}>{busy?"Saving…":action==="deleted"?"Recover card":"Undo this change"}</button>
    </div></>:loading?<p role="status">Loading history…</p>:<>
      {!items.length&&!error&&<p className="helperText">{action==="deleted"?"No recently deleted cards.":"No saved changes to undo."}</p>}
      {items.slice(0,pageSize).map(item=><div className={styles.entry} key={item.id}>
        <div><strong>{item.title}</strong><small>{new Date(item.happened_at).toLocaleString()}</small></div>
        <button className="btn secondary" disabled={busy} onClick={()=>review(item)}>Review</button>
      </div>)}
      <div className="buttonRow">{page>0&&<button className="btn ghost" disabled={busy} onClick={()=>setPage(page-1)}>Newer</button>}
      {items.length>pageSize&&<button className="btn ghost" disabled={busy} onClick={()=>setPage(page+1)}>Older</button>}</div>
    </>}
  </section>;
}

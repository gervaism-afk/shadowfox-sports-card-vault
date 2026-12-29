"use client";
import SupportInbox from "@/components/admin/SupportInbox";
import Alerts from "@/components/admin/Alerts";
import IoTimeline from "@/components/admin/IoTimeline";
import { useEffect, useState } from "react";
import { adminRequest } from "@/lib/admin-request";
type Run={started:string;state:string;stage:string;photos:number;records:number;bytes:number};
type Status = {
  recovery:{latest:Run|null;good:Run|null}|null;
  checkedAt: string;
  counts: { label: string; count: number | null; ok: boolean }[];
  storage: { ok: boolean; public: boolean };
  services: { name: string; configured: boolean; detail: string }[];
};
export default function SystemStatus() {
  const [data, setData] = useState<Status | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function load() {
    setBusy(true);
    setMessage("");
    try {
      setData(await adminRequest("/api/admin/system"));
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <div className="sfAdminShell">
      <div className="sfAdminTop">
        <div>
          <h1 className="sfPageTitle">System status</h1>
          <p className="vaultWelcomeCopy">
            Check database access, photo storage and service configuration.
          </p>
        </div>
        <button
          className="btn ghost"
          disabled={busy}
          onClick={() => void load()}
        >
          {busy ? "Checking…" : "Check status"}
        </button>
      </div>
      <Alerts/>
      <IoTimeline/>
      <SupportInbox/>
      {message ? (
        <p role="alert" className="workflowNotice">
          {message}
        </p>
      ) : null}
      {data ? (
        <>
          <Recovery info={data.recovery} refresh={load}/>
          <section className="panel">
            <h2>Database</h2>
            <dl className="adminStatusList">
              {data.counts.map((c) => (
                <div key={c.label}>
                  <dt>{c.label}</dt>
                  <dd>{c.ok ? c.count?.toLocaleString() : "Unavailable"}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="panel">
            <h2>Photo storage</h2>
            <p>
              {data.storage.ok
                ? "Card image bucket available"
                : "Card image bucket unavailable"}
            </p>
            <p className="helperText">
              {data.storage.public
                ? "Warning: Anyone with a card photo link can view it."
                : "Bucket is private or could not be checked."}
            </p>
          </section>
          <section className="panel">
            <h2>Services</h2>
            <ul className="adminSourceList">
              {data.services.map((s) => (
                <li key={s.name}>
                  <div>
                    <strong>{s.name}</strong>
                    <small>{s.detail}</small>
                  </div>
                  <span>
                    {s.configured ? "Configured" : "Missing configuration"}
                  </span>
                </li>
              ))}
            </ul>
            <p className="helperText">
              Configuration status does not guarantee provider access, credits
              or uptime. API keys are managed in Vercel.
            </p>
          </section>
          <p className="helperText">
            Checked {new Date(data.checkedAt).toLocaleString()}
          </p>
        </>
      ) : null}
    </div>
  );
}

function Recovery({info,refresh}:{info:Status["recovery"];refresh:()=>Promise<void>}){
  const [busy,setBusy]=useState(false),[note,setNote]=useState("");
  const good=info?.good,last=info?.latest;
  const running=last?.state==="running"&&Date.now()-Date.parse(last.started)<360000;
  const stale=!good||Date.now()-Date.parse(good.started)>36*3600000;
  const today=good?.started.slice(0,10)===new Date().toISOString().slice(0,10);
  async function start(){
    setBusy(true);setNote("");
    try{setNote((await adminRequest("/api/admin/recovery",{method:"POST"})).message);}
    catch(e){setNote(e instanceof Error?e.message:"Check status again.");}
    finally{await refresh();setBusy(false);}
  }
  return <section className="panel">
    <h2>Disaster recovery</h2>
    <p className="helperText">Daily at 05:00 UTC · Private off-site storage · 30 days, with at least seven successful backups once available</p>
    {busy||running?<p role="status">Copying and checking the backup…</p>:
      !info?<p role="alert">Backup status unavailable.</p>:
      last&&last.state!=="complete"?<p role="alert">Backup needs attention. Last step: {last.stage||"Timed out"}. Retry after checking storage.</p>:
      stale?<p role="alert">{good?"Backup overdue":"No verified backup yet"}</p>:<p>Backup verified</p>}
    {good&&<dl className="adminStatusList">
      <div><dt>Last recovery point</dt><dd>{new Date(good.started).toLocaleString()}</dd></div>
      <div><dt>Database rows</dt><dd>{good.records.toLocaleString()}</dd></div>
      <div><dt>Card photos</dt><dd>{good.photos.toLocaleString()}</dd></div>
      <div><dt>Storage before cleanup</dt><dd>{Math.ceil(good.bytes/1000000)} / 940 MB</dd></div>
    </dl>}
    {good?.bytes&&good.bytes>800000000?<p role="alert">Storage is nearly full. Review capacity before the next backup.</p>:null}
    <p className="helperText">Covers saved Vault data and photos across accounts. Passwords and unsynced device changes are excluded.</p>
    {!today&&<button className="btn ghost" disabled={busy||running||!info} onClick={()=>void start()}>Run backup now</button>}
    {note&&<p role="status">{note}</p>}
  </section>;
}

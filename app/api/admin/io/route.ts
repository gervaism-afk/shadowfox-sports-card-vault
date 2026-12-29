import { requireAdminApi } from "@/lib/auth/require-admin-api";
import { createAdminClient } from "@/lib/supabase/admin";
import { timeline } from "@/lib/io-timeline";
export const dynamic="force-dynamic";
export async function GET(request:Request){
  const auth=await requireAdminApi(request);
  if(!auth.ok)return Response.json({error:auth.error},{status:auth.status});
  const now=Date.now();
  const end=new URL(request.url).searchParams.get("end");
  const at=end?Date.parse(end):now;
  if(!Number.isFinite(at)||at>now+60000||at<now-14*86400000)
    return Response.json({error:"Choose a time within the past 14 days."},{status:400});
  const {data,error}=await createAdminClient().from("vault_io_samples")
    .select("sampled_at,counters,jobs,epoch").lte("sampled_at",new Date(at).toISOString())
    .gte("sampled_at",new Date(at-96*60000).toISOString())
    .order("sampled_at",{ascending:false}).limit(22);
  if(error)return Response.json({error:"Activity history unavailable."},{status:503});
  const last=data[0]?.sampled_at;
  return Response.json({asOf:new Date(at).toISOString(),last,stale:!last||at-Date.parse(last)>390000,
    intervals:timeline(data).filter(row=>Date.parse(row.end)>at-90*60000)},
    {headers:{"Cache-Control":"private, no-store"}});
}

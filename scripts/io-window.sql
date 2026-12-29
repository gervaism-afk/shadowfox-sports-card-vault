-- Replace WINDOW_END with the verified UTC end of the 60-minute dashboard interval.
with samples as (
 select sampled_at, jobs, counters, epoch,
 lag(counters) over w as prev, lag(epoch) over w as prior_epoch, lag(sampled_at) over w as since
 from public.vault_io_samples
 where sampled_at between timestamptz 'WINDOW_END' - interval '66 minutes' and timestamptz 'WINDOW_END'
 window w as (order by sampled_at)
), changes as (
 select since,sampled_at,jobs,epoch=prior_epoch as comparable, k as feature,
 (v->>0)::numeric-coalesce((prev->k->>0)::numeric,0) as n,
 (v->>1)::numeric-coalesce((prev->k->>1)::numeric,0) as r,
 (v->>2)::numeric-coalesce((prev->k->>2)::numeric,0) as d,
 (v->>3)::numeric-coalesce((prev->k->>3)::numeric,0) as w,
 (v->>4)::numeric-coalesce((prev->k->>4)::numeric,0) as t,
 (v->>5)::numeric-coalesce((prev->k->>5)::numeric,0) as x
 from samples cross join lateral jsonb_each(counters) as f(k,v)
 where prev is not null and sampled_at > timestamptz 'WINDOW_END' - interval '60 minutes'
)
select since,sampled_at,jobs,
 sampled_at-since>interval '390 seconds' or not bool_and(comparable) or min(least(n,r,d,w,t,x))<0 as incomplete,
 max(n) filter(where feature='Postgres I/O') as read_bytes,
 max(r) filter(where feature='Postgres I/O') as written_bytes,
 max(w) filter(where feature='Postgres I/O') as background_write_bytes,
 max(t) filter(where feature='Postgres I/O') as vacuum_write_bytes,
 max(x) filter(where feature='Postgres I/O') as wal_bytes,
 jsonb_object_agg(feature,jsonb_build_array(n,r,d,w,t,x))
 filter(where comparable and feature<>'Postgres I/O' and least(n,r,d,w,t,x)>=0 and greatest(n,r,d,w,t,x)>0) as calls_reads_dirtied_walbytes_temp_ms
from changes group by since,sampled_at,jobs order by sampled_at desc;

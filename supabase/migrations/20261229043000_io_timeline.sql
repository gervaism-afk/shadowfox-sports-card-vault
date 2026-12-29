-- One bounded aggregate row per five minutes. No query strings or account identifiers.
create table public.vault_io_samples (
  sampled_at timestamptz primary key,
  counters jsonb not null,
  jobs jsonb not null,
  epoch text not null
);
alter table public.vault_io_samples enable row level security;
revoke all on public.vault_io_samples from public, anon, authenticated, service_role;
grant select on public.vault_io_samples to service_role;

create function vault_internal.sample_io() returns void
language plpgsql security invoker set search_path='' as $$
declare
  stamp timestamptz := statement_timestamp();
  since_at timestamptz;
  workload jsonb;
  events jsonb;
begin
  select coalesce(max(sampled_at),stamp-interval '5 minutes') into since_at from public.vault_io_samples;
  with tagged as (
    select case
      when s.query like '%sample_io()%' or s.query like '%vault_io_samples%' then 'Diagnostics'
      when s.query like '%vault_backup_%' then 'Disaster recovery'
      when s.query like '%tims_inventory%' then 'Tim Horton Collections'
      when s.query like '%vault_devices%' then 'Device sync'
      when s.query like '%vault_recovery%' or s.query like '%daily_recovery%' then 'Restore points'
      when s.query like '%vault_incidents%' then 'Health and alerts'
      when s.query like '%sold_price%' or s.query like '%pricing_provider%' then 'Pricing'
      when s.query like '%beta_%' then 'Beta'
      when s.query like '%vault_support%' then 'Support'
      when r.rolname='supabase_storage_admin' or s.query like '%card_image_cleanup%' then 'Photo storage'
      when r.rolname='supabase_auth_admin' then 'Authentication'
      when s.query like '%vault_overview%' or s.query like '%"cards"%' then 'Cards and overview'
      when r.rolname in ('service_role','authenticated','anon') then 'Other API'
      else 'Other database'
    end as category, calls,shared_blks_read,shared_blks_dirtied,wal_bytes,temp_blks_written,total_exec_time
    from extensions.pg_stat_statements s join pg_catalog.pg_roles r on r.oid=s.userid
    where s.toplevel and s.dbid=(select oid from pg_catalog.pg_database where datname=current_database())
  ), grouped as (
    select category,jsonb_build_array(sum(calls),sum(shared_blks_read),sum(shared_blks_dirtied),
      sum(wal_bytes),sum(temp_blks_written),round(sum(total_exec_time)::numeric)) as totals
    from tagged group by category
  )
  select jsonb_object_agg(category,totals) into workload from grouped;
  -- Physical activity seen by PostgreSQL, including background processes. OS caches can absorb reads.
  select workload || jsonb_build_object('Postgres I/O',jsonb_build_array(
    sum(reads*op_bytes),sum(writes*op_bytes),sum(extends*op_bytes),
    sum(writes*op_bytes) filter(where backend_type in ('checkpointer','background writer')),
    sum(writes*op_bytes) filter(where backend_type='autovacuum worker'),
    (select wal_bytes from pg_catalog.pg_stat_wal)))
  into workload from pg_catalog.pg_stat_io;
  select coalesce(jsonb_agg(e),'[]'::jsonb) into events from (
    select jsonb_build_object('name',j.jobname,'start',d.start_time,'end',d.end_time,'state',d.status) e
    from cron.job_run_details d join cron.job j using(jobid)
    where j.jobname in ('vault-daily-recovery','vault-expire-history','vault-expire-support')
      and d.start_time >= since_at-interval '1 day' and (d.end_time is null or d.end_time>since_at)
    union all
    select jsonb_build_object('name','Disaster recovery','start',started,'end',finished,'state',state)
    from vault_internal.backup_runs where started >= since_at-interval '1 day' and (finished is null or finished>since_at)
  ) runs;
  insert into public.vault_io_samples
  select stamp,workload,events,concat(stats_reset,'/',dealloc,'/',pg_postmaster_start_time())
  from extensions.pg_stat_statements_info;
  delete from public.vault_io_samples where sampled_at < stamp-interval '14 days';
end $$;
revoke all on function vault_internal.sample_io() from public,anon,authenticated,service_role;
select vault_internal.sample_io();
select cron.schedule('vault-io-sample','2-59/5 * * * *','select vault_internal.sample_io()');

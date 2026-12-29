-- Best-effort beta counters. No scan contents, image references or event log.
create table vault_internal.beta_scans (
 collector uuid primary key references auth.users(id) on delete cascade,
 scans bigint not null default 1, latest timestamptz not null default now()
);
revoke all on vault_internal.beta_scans from public, anon, authenticated;

create function public.beta_scan_complete() returns void
language sql security definer set search_path='' as $$
 insert into vault_internal.beta_scans(collector)
 select auth.uid() where exists(select 1 from vault_internal.beta_invites
    where collector=auth.uid() and redeemed is not null)
 on conflict(collector) do update set scans=vault_internal.beta_scans.scans+1,latest=now()
 where vault_internal.beta_scans.latest < now()-interval '1 second'
$$;
revoke all on function public.beta_scan_complete() from public,anon;
grant execute on function public.beta_scan_complete() to authenticated;

create function public.beta_command() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and role='admin') then
   raise exception 'Administrator required' using errcode='42501';
 end if;
 return (
  with testers as (
   select collector, min(redeemed) joined from vault_internal.beta_invites
    where redeemed is not null and collector is not null group by collector
  ), roster as (
   select p.username, t.joined, c.cards, coalesce(s.scans,0) scans,
    greatest(u.last_sign_in_at,s.latest,c.latest,
      (select max(last_seen) from public.vault_devices where user_id=t.collector),
      (select max(created) from vault_internal.beta_reports where author=t.collector)) seen
   from testers t join auth.users u on u.id=t.collector join public.profiles p on p.id=t.collector
   left join vault_internal.beta_scans s on s.collector=t.collector
   cross join lateral (select count(*) cards,max(updated_at) latest from public.cards
     where user_id=t.collector and created_at>=t.joined) c
  )
  select jsonb_build_object(
   'checked',now(),'mode',(select mode from vault_internal.beta_settings),
   'sent',(select count(*) from vault_internal.beta_mail where state='sent'),
   'failed',(select count(*) from vault_internal.beta_mail where state='failed' or state='unknown' or (state='sending' and started<now()-interval '2 minutes')),
   'accepted',count(redeemed),'started',min(redeemed),
   'available',count(*) filter(where redeemed is null and revoked is null and expires>now() and not exists(
      select 1 from vault_internal.beta_mail m where m.code=i.code and m.state<>'failed')),
   'pending',count(*) filter(where redeemed is null and revoked is null and expires>now() and exists(
      select 1 from vault_internal.beta_mail m where m.code=i.code and m.state='sent')),
   'bugs',(select count(*) from vault_internal.beta_reports where status<>'Resolved' and kind='bug'),
   'feedback',(select count(*) from vault_internal.beta_reports where status<>'Resolved' and kind='feedback'),
   'dbBytes',pg_catalog.pg_database_size(current_database()),
   'backup',(select max(finished) from vault_internal.backup_runs where state='complete'),
   'roster',coalesce((select jsonb_agg(to_jsonb(r) order by seen desc nulls last,username) from roster r),'[]'::jsonb)
  ) from vault_internal.beta_invites i
 );
end $$;
revoke all on function public.beta_command() from public,anon;
grant execute on function public.beta_command() to authenticated;

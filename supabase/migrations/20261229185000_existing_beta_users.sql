-- Explicit periods preserve gaps when an administrator pauses and resumes testing.
create table vault_internal.beta_periods (
  collector uuid not null references auth.users(id) on delete cascade,
  joined timestamptz not null, ended timestamptz,
  primary key (collector,joined), check(ended is null or ended>=joined)
);
create unique index beta_one_open_period on vault_internal.beta_periods(collector) where ended is null;
revoke all on vault_internal.beta_periods from public,anon,authenticated;

-- Include invitation redemptions without touching the registration path.
create view vault_internal.beta_period_history as
 select collector,joined,ended from vault_internal.beta_periods
 union all
 select i.collector,min(i.redeemed),null::timestamptz from vault_internal.beta_invites i
 where i.collector is not null and i.redeemed is not null and not exists
  (select from vault_internal.beta_periods p where p.collector=i.collector)
 group by i.collector;
revoke all on vault_internal.beta_period_history from public,anon,authenticated;

create or replace function public.beta_scan_complete() returns void
language sql security definer set search_path='' as $$
 insert into vault_internal.beta_scans(collector)
 select auth.uid() where exists(select from vault_internal.beta_period_history h
   join public.profiles p on p.id=h.collector where h.collector=auth.uid() and h.ended is null and p.role='user')
 on conflict(collector) do update set scans=vault_internal.beta_scans.scans+1,latest=now()
 where vault_internal.beta_scans.latest < now()-interval '1 second'
$$;

create or replace function public.beta_command() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.profiles where id=auth.uid() and role='admin') then
   raise exception 'Administrator required' using errcode='42501';
 end if;
 return (
  with periods as (select h.* from vault_internal.beta_period_history h join public.profiles p
    on p.id=h.collector where p.role='user'),
  people as (
   select p.id,p.username,t.joined,c.cards,c.saved,coalesce(s.scans,0) scans,r.feedback,r.bugs,
     greatest(u.last_sign_in_at,s.latest,c.latest,r.latest,
       (select max(last_seen) from public.vault_devices where user_id=p.id)) seen
   from public.profiles p join auth.users u on u.id=p.id
   left join periods t on t.collector=p.id and t.ended is null
   left join vault_internal.beta_scans s on s.collector=p.id
   cross join lateral (
     select count(*) saved,max(updated_at) latest,count(*) filter(where exists(
       select from periods h where h.collector=p.id and c.created_at>=h.joined and
       (h.ended is null or c.created_at<h.ended))) cards from public.cards c where user_id=p.id
   ) c
   cross join lateral (
     select count(*) filter(where kind='feedback') feedback,count(*) filter(where kind='bug') bugs,
       max(created) latest from vault_internal.beta_reports where author=p.id
   ) r where p.role='user'
  )
  select jsonb_build_object(
   'checked',now(),'mode',(select mode from vault_internal.beta_settings),
   'sent',(select count(*) from vault_internal.beta_mail where state='sent'),
   'failed',(select count(*) from vault_internal.beta_mail where state='failed' or state='unknown' or (state='sending' and started<now()-interval '2 minutes')),
   'accepted',count(redeemed),'started',(select min(joined) from periods),
   'available',count(*) filter(where redeemed is null and revoked is null and expires>now() and not exists(
      select 1 from vault_internal.beta_mail m where m.code=i.code and m.state<>'failed')),
   'pending',count(*) filter(where redeemed is null and revoked is null and expires>now() and exists(
      select 1 from vault_internal.beta_mail m where m.code=i.code and m.state='sent')),
   'bugs',(select count(*) from vault_internal.beta_reports where author in (select id from people where joined is not null) and status<>'Resolved' and kind='bug'),
   'feedback',(select count(*) from vault_internal.beta_reports where author in (select id from people where joined is not null) and status<>'Resolved' and kind='feedback'),
   'dbBytes',pg_catalog.pg_database_size(current_database()),
   'backup',(select max(finished) from vault_internal.backup_runs where state='complete'),
   'people',coalesce((select jsonb_agg(to_jsonb(r) order by username) from people r),'[]'::jsonb),
   'roster',coalesce((select jsonb_agg(to_jsonb(r) order by seen desc nulls last,username) from people r where joined is not null),'[]'::jsonb)
  ) from vault_internal.beta_invites i
 );
end $$;
create function public.beta_participation(target uuid, include_tester boolean, previous_joined timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare since timestamptz;
begin
 if not exists(select from public.profiles where id=auth.uid() and role='admin') then
   raise exception 'Administrator required' using errcode='42501';
 end if;
 perform 1 from public.profiles where id=target and role='user' for update;
 if not found then raise exception 'Collector unavailable'; end if;
 select joined into since from vault_internal.beta_period_history where collector=target and ended is null;
 if include_tester is null or previous_joined is distinct from since or include_tester=(since is not null)
 then raise exception 'Participation changed. Refresh and try again.'; end if;
 if include_tester then
   insert into vault_internal.beta_periods(collector,joined) values(target,clock_timestamp());
 else
   update vault_internal.beta_periods set ended=clock_timestamp() where collector=target and ended is null;
   if not found then
     insert into vault_internal.beta_periods(collector,joined,ended) values(target,since,clock_timestamp());
   end if;
 end if;
end $$;
revoke all on function public.beta_participation(uuid,boolean,timestamptz) from public,anon;
grant execute on function public.beta_participation(uuid,boolean,timestamptz) to authenticated;

-- Extend the existing service-only export. Exclude sender secrets, diagnostic counters and operational run locks.
create or replace function public.vault_backup_export() returns text language sql stable security definer set search_path='' as $$
 select json_build_object('at',now(),'tables',json_build_object(
    'beta_periods',array(select row_to_json(r) from vault_internal.beta_periods r),
    'beta_scans',array(select row_to_json(r) from vault_internal.beta_scans r),
    'beta_settings',array(select row_to_json(r) from vault_internal.beta_settings r),
    'beta_invites',array(select row_to_json(r) from vault_internal.beta_invites r),
    'beta_reports',array(select row_to_json(r) from vault_internal.beta_reports r),
    'beta_mail',array(select row_to_json(r) from vault_internal.beta_mail r),
    'support_requests',array(select row_to_json(r) from vault_internal.support_requests r),
    'incidents',array(select row_to_json(r) from vault_internal.incidents r),
    'profiles',array(select row_to_json(r) from public.profiles r),
    'cards',array(select row_to_json(r) from public.cards r),
    'binders',array(select row_to_json(r) from public.binders r),
    'binder_cards',array(select row_to_json(r) from public.binder_cards r),
    'want_list',array(select row_to_json(r) from public.want_list r),
    'set_checklists',array(select row_to_json(r) from public.set_checklists r),
    'card_transactions',array(select row_to_json(r) from public.card_transactions r),
    'tims_inventory',array(select row_to_json(r) from public.tims_inventory r),
    'vault_devices',array(select row_to_json(r) from public.vault_devices r),
    'vault_recovery',array(select row_to_json(r) from public.vault_recovery r),
    'card_history',array(select row_to_json(r) from public.card_history r),
    'admin_activity',array(select row_to_json(r) from public.admin_activity r),
    'portfolio_snapshots',array(select row_to_json(r) from public.portfolio_snapshots r),
    'site_content',array(select row_to_json(r) from public.site_content r),
    'card_image_cleanup',array(select row_to_json(r) from public.card_image_cleanup r),
    'pricing_provider_checks',array(select row_to_json(r) from public.pricing_provider_checks r),
    'sold_price_cache',array(select row_to_json(r) from public.sold_price_cache r),
    'sold_price_budget',array(select row_to_json(r) from public.sold_price_budget r)),
    'accounts',array(select json_build_object('id',u.id,'email',u.email,'confirmed',u.email_confirmed_at) from auth.users u),
    'photos',array(select json_build_object('name',name,'version',version,'size',(metadata->>'size')::bigint,
      'mime',metadata->>'mimetype','etag',metadata->>'eTag') from storage.objects where bucket_id='card-images')
 )::text
$$;
revoke all on function public.vault_backup_export() from public,anon,authenticated;
grant execute on function public.vault_backup_export() to service_role;

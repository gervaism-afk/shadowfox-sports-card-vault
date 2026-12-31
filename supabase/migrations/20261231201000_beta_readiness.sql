-- A single bounded record per tester, no browsing log or card contents.
create table vault_internal.beta_usage(
 collector uuid primary key references auth.users(id) on delete cascade,
 first_day date not null, returned boolean not null default false, tims boolean not null default false
);
alter table vault_internal.beta_usage enable row level security;
revoke all on vault_internal.beta_usage from public,anon,authenticated;

create function vault_internal.beta_visit(tracker boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare viewer uuid:=auth.uid(); today date:=(now() at time zone 'UTC')::date;
begin
 if not exists(select from vault_internal.beta_period_history h join public.profiles p on p.id=h.collector
    where h.collector=viewer and h.ended is null and p.role='user') then return; end if;
 if exists(select from vault_internal.beta_usage where collector=viewer and (returned or first_day>=today)
    and (tims or not coalesce(tracker,false))) then return; end if;
 insert into vault_internal.beta_usage as u(collector,first_day,tims) values(viewer,today,coalesce(tracker,false))
 on conflict(collector) do update set returned=u.returned or u.first_day<excluded.first_day,
   tims=u.tims or excluded.tims;
end $$;
revoke all on function vault_internal.beta_visit(boolean) from public,anon;
grant execute on function vault_internal.beta_visit(boolean) to authenticated;

create function public.beta_visit(tracker boolean default false)
returns void language sql security invoker set search_path='' as $$
 select vault_internal.beta_visit(tracker)
$$;
revoke all on function public.beta_visit(boolean) from public,anon;
grant execute on function public.beta_visit(boolean) to authenticated;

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
   select p.id,p.username,t.joined,w.welcome_seen_at,
     case when w.welcome_seen_at is not null then 'seen'
          when w.welcome_pending then 'pending'
          when w.joined between timestamptz '2026-12-29 19:47:55.916950+00'
                         and timestamptz '2026-12-29 19:47:55.943702+00' then 'dismissed'
     end welcome_status,c.cards,c.saved,coalesce(s.scans,0) scans,r.feedback,r.bugs,
     greatest(u.last_sign_in_at,s.latest,c.latest,r.latest,
       (select max(last_seen) from public.vault_devices where user_id=p.id)) seen
   from public.profiles p join auth.users u on u.id=p.id
   left join periods t on t.collector=p.id and t.ended is null
   left join vault_internal.beta_periods w on w.collector=p.id and w.joined=t.joined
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
  , testers as (select * from people where joined is not null),
  reports as (
    select b.kind,b.status from vault_internal.beta_reports b join testers t on t.id=b.author
    where exists(select from periods h where h.collector=b.author and b.created>=h.joined
      and (h.ended is null or b.created<h.ended))
  )
  select jsonb_build_object(
   'readiness',jsonb_build_object(
     'visitors',(select count(*) from testers t join vault_internal.beta_usage u on u.collector=t.id),
     'returning',(select count(*) from testers t join vault_internal.beta_usage u on u.collector=t.id where u.returned),
     'tims',(select count(*) from testers t join vault_internal.beta_usage u on u.collector=t.id where u.tims),
     'reported',(select count(*) from reports),
     'resolved',(select count(*) from reports where kind='bug' and status='Resolved'),
     'openBugs',(select count(*) from reports where kind='bug' and status<>'Resolved'),
     'alerts',(select count(*) from vault_internal.incidents where acknowledged is null and code<>'test')
   ),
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

create or replace function public.vault_backup_export() returns text language sql stable security definer set search_path='' as $$
 select json_build_object('at',now(),'tables',json_build_object(
    'beta_usage',array(select row_to_json(r) from vault_internal.beta_usage r),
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

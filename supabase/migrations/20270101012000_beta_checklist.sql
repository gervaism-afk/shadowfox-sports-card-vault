-- Nullable for restores from earlier backups. Only one task is changed per request.
alter table vault_internal.beta_usage add column checklist jsonb;

create function vault_internal.beta_checklist(task text, choice text, previous text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare viewer uuid:=auth.uid(); items jsonb;
begin
 if viewer is null then return null; end if;
 if task is not null then
   perform 1 from public.profiles where id=viewer and role='user' for update;
 end if;
 if not exists(select from vault_internal.beta_period_history h join public.profiles p on p.id=h.collector
    where h.collector=viewer and h.ended is null and p.role='user') then return null; end if;
 if task is not null then
   if task not in ('add','search','scan','tims','sync','feedback') or choice is null or choice not in ('done','blocked','todo')
   then raise exception 'Invalid checklist value'; end if;
   insert into vault_internal.beta_usage(collector,first_day) values(viewer,(now() at time zone 'UTC')::date)
     on conflict(collector) do nothing;
   select coalesce(checklist,'{}'::jsonb) into items from vault_internal.beta_usage where collector=viewer for update;
   if coalesce(items->>task,'todo') is distinct from previous then raise exception 'Checklist changed'; end if;
   update vault_internal.beta_usage set checklist=case when choice='todo' then items-task
     else jsonb_set(items,array[task],to_jsonb(choice)) end where collector=viewer;
 end if;
 return coalesce((select checklist from vault_internal.beta_usage where collector=viewer),'{}'::jsonb);
end $$;
revoke all on function vault_internal.beta_checklist(text,text,text) from public,anon;
grant execute on function vault_internal.beta_checklist(text,text,text) to authenticated;
create function public.beta_checklist(task text default null, choice text default null, previous text default null)
returns jsonb language sql security invoker set search_path='' as $$
 select vault_internal.beta_checklist(task,choice,previous)
$$;
revoke all on function public.beta_checklist(text,text,text) from public,anon;
grant execute on function public.beta_checklist(text,text,text) to authenticated;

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
   select p.id,p.username,t.joined,
     case when t.joined is not null then coalesce(v.checklist,'{}'::jsonb) end checklist,w.welcome_seen_at,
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
   left join vault_internal.beta_usage v on v.collector=p.id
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

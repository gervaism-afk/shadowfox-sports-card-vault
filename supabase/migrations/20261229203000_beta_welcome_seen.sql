alter table vault_internal.beta_periods add column welcome_seen_at timestamptz;

-- Record only the first display. Acknowledgement also covers quick taps and older clients.
create function public.beta_welcome_seen() returns void
language sql security definer set search_path='' as $$
 update vault_internal.beta_periods set welcome_seen_at=now()
 where collector=auth.uid() and ended is null and welcome_pending and welcome_seen_at is null
 and exists(select from public.profiles where id=auth.uid() and role='user');
$$;
revoke all on function public.beta_welcome_seen() from public,anon;
grant execute on function public.beta_welcome_seen() to authenticated;

create or replace function public.beta_welcome(dismiss boolean default false)
returns boolean language plpgsql security definer set search_path='' as $$
declare viewer uuid := auth.uid();
begin
 if not exists(select from public.profiles where id=viewer and role='user') then return false; end if;
 if dismiss then
   update vault_internal.beta_periods set welcome_pending=false,
     welcome_seen_at=coalesce(welcome_seen_at,now())
   where collector=viewer and ended is null and welcome_pending;
   return false;
 end if;
 return exists(select from vault_internal.beta_periods where collector=viewer and ended is null and welcome_pending);
end $$;
revoke all on function public.beta_welcome(boolean) from public,anon;
grant execute on function public.beta_welcome(boolean) to authenticated;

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

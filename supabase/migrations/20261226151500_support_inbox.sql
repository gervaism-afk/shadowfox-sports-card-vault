create table vault_internal.support_requests(
 id uuid primary key default gen_random_uuid(),
 received timestamptz not null default now(),
 handled timestamptz,
 topic text not null check(topic in ('account','collection','technical','privacy','other')),
 email text not null check(length(email) between 3 and 254),
 message text not null check(length(message) between 10 and 2000),
 source_key text not null check(length(source_key)=64)
);
alter table vault_internal.support_requests enable row level security;
revoke all on vault_internal.support_requests from public,anon,authenticated;
create index support_received on vault_internal.support_requests(received);
create function public.vault_support(op text,subject text default null,reply text default null,
  body text default null,source_id text default null,ticket uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ref uuid;
begin
 if op='submit' then
   perform pg_advisory_xact_lock(196531024);
   if (select count(*) from vault_internal.support_requests where source_key=source_id and received>now()-interval '1 hour')>=5
     or (select count(*) from vault_internal.support_requests where received>now()-interval '24 hours')>=300 then
     return jsonb_build_object('limited',true);
   end if;
   insert into vault_internal.support_requests(topic,email,message,source_key)
   values(subject,reply,body,source_id) returning id into ref;
   return jsonb_build_object('reference',ref);
 elsif op='count' then
   return (select to_jsonb(count(*)) from vault_internal.support_requests where handled is null);
 elsif op='close' then
   update vault_internal.support_requests set handled=now() where id=ticket and handled is null;
 elsif op<>'list' or op is null then raise exception 'Invalid action';
 end if;
 return coalesce((select jsonb_agg(to_jsonb(t)) from
   (select id,topic,email,message,received from vault_internal.support_requests where handled is null order by received limit 40) t),'[]'::jsonb);
end $$;
revoke all on function public.vault_support(text,text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.vault_support(text,text,text,text,text,uuid) to service_role;

select cron.schedule('vault-expire-support','35 6 * * *',
  $$delete from vault_internal.support_requests where received < now()-interval '90 days'$$);

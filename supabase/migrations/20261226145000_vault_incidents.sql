-- Fixed categories only. Never store request bodies, URLs, identifiers or stacks.
create table vault_internal.incidents (
 code text primary key check(code in ('browser','collection','overview','upload','photo','server','backup','catalog','identify','pricing','test')),
 first_seen timestamptz not null, last_seen timestamptz not null,
 occurrences int not null default 1, acknowledged timestamptz
);
alter table vault_internal.incidents enable row level security;
revoke all on vault_internal.incidents from public, anon, authenticated;

create function public.vault_incidents(operation text, category text default null, observed timestamptz default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if operation='report' then
   insert into vault_internal.incidents as i(code,first_seen,last_seen)
   values(category,now(),now())
   on conflict(code) do update set
     first_seen=case when i.acknowledged is not null then now() else i.first_seen end,
     occurrences=case when i.acknowledged is not null then 1 else i.occurrences+1 end,
     last_seen=now(),acknowledged=null
   where i.acknowledged is not null or i.last_seen<now()-interval '30 seconds';
 elsif operation='ack' then
   update vault_internal.incidents set acknowledged=now()
   where code=category and last_seen=observed and acknowledged is null;
 elsif operation<>'list' or operation is null then
   raise exception 'Invalid operation';
 end if;
 return coalesce((select jsonb_agg(to_jsonb(i) order by last_seen desc)
   from vault_internal.incidents i where acknowledged is null or acknowledged>now()-interval '7 days'),'[]'::jsonb);
end $$;
revoke all on function public.vault_incidents(text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.vault_incidents(text,text,timestamptz) to service_role;

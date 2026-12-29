-- Only keyed hashes and times. No addresses, credentials or reset links.
create table public.vault_reset_requests (
  source_id text not null, recipient_id text not null, requested timestamptz not null default now()
);
alter table public.vault_reset_requests enable row level security;
revoke all on public.vault_reset_requests from public,anon,authenticated;
grant select,insert,delete on public.vault_reset_requests to service_role;
create function public.reserve_vault_reset(source_hash text, recipient_hash text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  perform pg_advisory_xact_lock(196531025);
  delete from public.vault_reset_requests where requested < now()-interval '1 hour';
  if exists(select from public.vault_reset_requests where recipient_id=recipient_hash and requested>now()-interval '1 minute')
    or (select count(*) from public.vault_reset_requests where recipient_id=recipient_hash)>=4
    or (select count(*) from public.vault_reset_requests where source_id=source_hash)>=12
    or (select count(*) from public.vault_reset_requests)>=120 then
    return false;
  end if;
  insert into public.vault_reset_requests(source_id,recipient_id) values(source_hash,recipient_hash);
  return true;
end $$;
revoke all on function public.reserve_vault_reset(text,text) from public,anon,authenticated;
grant execute on function public.reserve_vault_reset(text,text) to service_role;

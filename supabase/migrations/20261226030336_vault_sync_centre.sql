create extension if not exists pg_cron;
create schema if not exists vault_internal;
revoke all on schema vault_internal from public, anon, authenticated;

create table public.vault_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  label text not null check (length(label) between 1 and 64),
  state text not null check (state in ('synced','pending','conflict')),
  revision uuid,
  last_seen timestamptz not null default now(),
  last_sync timestamptz,
  primary key(user_id,device_id)
);
alter table public.vault_devices enable row level security;
revoke all on public.vault_devices from public,anon,authenticated;
grant select,insert,update on public.vault_devices to authenticated;
create policy own_devices on public.vault_devices for all to authenticated
  using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

create function vault_internal.device_time() returns trigger
language plpgsql set search_path='' as $$
begin
  new.last_seen=now();
  new.last_sync=case when new.state='synced' then now() when tg_op='UPDATE' then old.last_sync end;
  return new;
end $$;
create trigger stamp_device before insert or update on public.vault_devices
  for each row execute function vault_internal.device_time();

create table public.vault_recovery (
  user_id uuid not null references auth.users(id) on delete cascade,
  saved_on date not null default (now() at time zone 'UTC')::date,
  saved_at timestamptz not null default now(),
  cards jsonb not null,
  tims jsonb not null,
  primary key(user_id,saved_on)
);
alter table public.vault_recovery enable row level security;
revoke all on public.vault_recovery from public,anon,authenticated;
grant select on public.vault_recovery to authenticated;
create policy read_own_recovery on public.vault_recovery for select to authenticated
  using(user_id=(select auth.uid()));

-- Executed by the scheduler role only. Keep card details without photo data or account IDs.
create function vault_internal.daily_recovery() returns void
language sql security invoker set search_path='' as $$
  insert into public.vault_recovery(user_id,cards,tims)
  select coalesce(c.user_id,t.user_id),coalesce(c.items,'[]'::jsonb),coalesce(t.entries,'{}'::jsonb)
  from (select user_id,jsonb_agg(to_jsonb(x) - array['user_id','front_image_url','back_image_url'] order by x.id) items
    from public.cards x group by user_id) c full join public.tims_inventory t using(user_id)
  on conflict(user_id,saved_on) do nothing;
  delete from public.vault_recovery where saved_on < (now() at time zone 'UTC')::date - 29;
  delete from public.vault_devices where last_seen < now()-interval '90 days';
$$;
revoke all on all functions in schema vault_internal from public,anon,authenticated;
select vault_internal.daily_recovery();
select cron.schedule('vault-daily-recovery','15 4 * * *','select vault_internal.daily_recovery()');

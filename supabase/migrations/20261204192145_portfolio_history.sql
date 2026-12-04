-- One observed valuation per UTC day. Existing card and financial records are untouched.
create table public.portfolio_snapshots (
 user_id uuid not null references auth.users(id) on delete cascade,
 observed_on date not null default (now() at time zone 'UTC')::date,
 captured_at timestamptz not null default now(),
 value_cad numeric not null check (value_cad >= 0),
 copies bigint not null check (copies >= 0),
 priced_copies bigint not null check (priced_copies between 0 and copies),
 entries bigint not null check (entries >= 0),
 primary key (user_id, observed_on)
);
alter table public.portfolio_snapshots enable row level security;
revoke all on public.portfolio_snapshots from public, anon, authenticated;
grant select on public.portfolio_snapshots to authenticated;
grant all on public.portfolio_snapshots to service_role;
create policy portfolio_owner_read on public.portfolio_snapshots for select to authenticated
 using ((select auth.uid()) = user_id);

-- The private helper accepts no owner or valuation supplied by the caller.
create function private.capture_portfolio_snapshot() returns void
language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid();
begin
 if owner_id is null then raise exception 'Sign in to record portfolio history'; end if;
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 17));
 insert into public.portfolio_snapshots(user_id,value_cad,copies,priced_copies,entries)
 select owner_id,coalesce(sum(estimated_value_cad * quantity),0),coalesce(sum(quantity),0),
 coalesce(sum(quantity) filter(where estimated_value_cad > 0),0),count(*)
 from public.cards where user_id=owner_id
 on conflict(user_id,observed_on) do update set captured_at=now(),value_cad=excluded.value_cad,
 copies=excluded.copies,priced_copies=excluded.priced_copies,entries=excluded.entries;
end;
$$;
revoke all on function private.capture_portfolio_snapshot() from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.capture_portfolio_snapshot() to authenticated;
create function public.capture_portfolio_snapshot() returns void language sql security invoker
 set search_path = '' as $$ select private.capture_portfolio_snapshot(); $$;
revoke all on function public.capture_portfolio_snapshot() from public,anon;
grant execute on function public.capture_portfolio_snapshot() to authenticated;

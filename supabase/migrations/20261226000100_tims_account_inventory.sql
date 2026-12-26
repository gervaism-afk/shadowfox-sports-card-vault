-- Separate from portfolio cards. Each successful edit rotates the revision.
create table public.tims_inventory (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision uuid not null default gen_random_uuid(),
  entries jsonb not null default '{}'::jsonb,
  constraint tims_inventory_size check (
    jsonb_typeof(entries) = 'object' and octet_length(entries::text) <= 2500000
  )
);
alter table public.tims_inventory enable row level security;
revoke all on table public.tims_inventory from public, anon, authenticated;
grant select, insert on table public.tims_inventory to authenticated;
grant update (revision, entries) on public.tims_inventory to authenticated;
create policy "Read own Tim Hortons inventory" on public.tims_inventory
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own Tim Hortons inventory" on public.tims_inventory
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Edit own Tim Hortons inventory" on public.tims_inventory
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

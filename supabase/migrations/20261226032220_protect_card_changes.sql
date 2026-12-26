-- Account-owned recovery records. Mutations and snapshots commit together.
revoke truncate,trigger,references on public.cards from public,anon,authenticated;
create table public.card_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  card_id uuid,
  action text not null check(action in ('deleted','edited','tims')),
  title text not null,
  previous jsonb not null,
  following jsonb,
  binders uuid[],
  sales uuid[],
  happened_at timestamptz not null default clock_timestamp(),
  restored_at timestamptz
);
alter table public.card_history enable row level security;
revoke all on public.card_history from public,anon,authenticated;
grant select on public.card_history to authenticated;
create policy own_history on public.card_history for select to authenticated
  using(user_id=(select auth.uid()) and happened_at>now()-interval '30 days');
create index card_history_owner on public.card_history(user_id,happened_at desc);
create index card_history_expiry on public.card_history(happened_at);

create function vault_internal.capture_card() returns trigger
language plpgsql security definer set search_path='' as $$
declare b uuid[]; s uuid[]; after_card jsonb;
begin
  if tg_op='DELETE' then
    if not exists(select 1 from auth.users where id=old.user_id) then return old; end if;
    select array_agg(binder_id) into b from public.binder_cards where user_id=old.user_id and card_id=old.id;
    select array_agg(id) into s from public.card_transactions where user_id=old.user_id and card_id=old.id;
  else
    new.updated_at=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');
    after_card=to_jsonb(new)-'updated_at';
    if after_card=to_jsonb(old)-'updated_at' then return new; end if;
  end if;
  insert into public.card_history(user_id,card_id,action,title,previous,following,binders,sales)
    values(old.user_id,old.id,case when tg_op='DELETE' then 'deleted' else 'edited' end,
    concat_ws(' · ',nullif(old.player,''),nullif(old.year,''),nullif(old.brand,''),nullif(old.card_number,'')),
    to_jsonb(old),after_card,b,s);
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger vault_card_capture before update or delete on public.cards
  for each row execute function vault_internal.capture_card();

-- Keep only changed Tim Horton keys, including quantities and visibility choices.
create function vault_internal.capture_tims() returns trigger
language plpgsql security definer set search_path='' as $$
declare prior jsonb; later jsonb; n integer;
begin
  if old.entries=new.entries then return new; end if;
  select jsonb_object_agg(k,old.entries->k),jsonb_object_agg(k,new.entries->k),count(*)
    into prior,later,n from jsonb_object_keys(old.entries||new.entries) k
    where old.entries->k is distinct from new.entries->k;
  insert into public.card_history(user_id,action,title,previous,following)
  values(old.user_id,'tims','Tim Horton Collections · '||n||case when n=1 then ' change' else ' changes' end,prior,later);
  return new;
end $$;
create trigger vault_tims_capture before update of entries on public.tims_inventory
  for each row execute function vault_internal.capture_tims();

-- Hold earlier photos while they can still be restored. Expiry hands unused images
-- to the existing per-user cleanup queue, which checks active references again.
drop trigger shadowfox_queue_removed_images on public.cards;
create function vault_internal.expire_cards() returns void
language plpgsql security invoker set search_path='' as $$
begin
  with expired as (
    delete from public.card_history where happened_at<=now()-interval '30 days'
    returning user_id,previous,card_id
  ), urls as (
    select distinct user_id,unnest(array[previous->>'front_image_url',previous->>'back_image_url']) image
      from expired where card_id is not null
  )
  insert into public.card_image_cleanup(user_id,image_url)
    select u.user_id,u.image from urls u
    where split_part(u.image,'/storage/v1/object/public/card-images/',2) like u.user_id::text||'/%'
    and not exists(select from public.cards c where c.user_id=u.user_id and u.image in (c.front_image_url,c.back_image_url))
    and not exists(select from public.card_history h where h.user_id=u.user_id and h.happened_at>now()-interval '30 days'
      and u.image in (h.previous->>'front_image_url',h.previous->>'back_image_url'))
  on conflict(user_id,image_url) do nothing;
end $$;

-- A restore can only reverse the exact change the owner reviewed. Later edits
-- to unrelated Tim Horton cards are retained.
create function vault_internal.undo_card(change_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid:=auth.uid(); h public.card_history; prior public.cards; live jsonb;
begin
  if owner_id is null then raise exception 'Sign in to restore a change.'; end if;
  select * into h from public.card_history where id=change_id and user_id=owner_id
    and happened_at>now()-interval '30 days' and restored_at is null for update;
  if not found then raise exception 'This change has expired or was already restored.'; end if;
  if h.action='tims' then
    select entries into live from public.tims_inventory where user_id=owner_id for update;
    if live is null or exists(select from jsonb_each(h.following) x
      where coalesce(live->x.key,'null'::jsonb) is distinct from x.value)
    then raise exception 'These Tim Horton entries changed again. Newer changes were kept.'; end if;
    update public.tims_inventory set entries=jsonb_strip_nulls(live||h.previous),revision=gen_random_uuid()
      where user_id=owner_id;
  else
    prior=jsonb_populate_record(null::public.cards,h.previous);
    if prior.user_id is distinct from owner_id or prior.id is distinct from h.card_id then raise exception 'Invalid history.'; end if;
    if h.action='deleted' then
      prior.updated_at=clock_timestamp();
      insert into public.cards select prior.* on conflict(id) do nothing;
      if not found then raise exception 'This card already exists. Nothing was overwritten.'; end if;
      insert into public.binder_cards(user_id,card_id,binder_id)
        select owner_id,prior.id,id from public.binders where user_id=owner_id and id=any(h.binders)
        on conflict do nothing;
      update public.card_transactions set card_id=prior.id where user_id=owner_id and id=any(h.sales) and card_id is null;
    else
      update public.cards c set sport=prior.sport,player=prior.player,year=prior.year,brand=prior.brand,
        set_name=prior.set_name,subset=prior.subset,card_number=prior.card_number,team=prior.team,
        rookie=prior.rookie,autograph=prior.autograph,relic_patch=prior.relic_patch,serial_number=prior.serial_number,
        parallel=prior.parallel,grading_company=prior.grading_company,grade=prior.grade,quantity=prior.quantity,
        estimated_value_cad=prior.estimated_value_cad,notes=prior.notes,front_image_url=prior.front_image_url,
        back_image_url=prior.back_image_url,price_evidence=prior.price_evidence
      where c.user_id=owner_id and c.id=h.card_id and to_jsonb(c)-'updated_at'=h.following;
      if not found then raise exception 'This card changed again. Newer changes were kept.'; end if;
    end if;
  end if;
  update public.card_history set restored_at=clock_timestamp() where id=h.id;
end $$;
revoke all on all functions in schema vault_internal from public,anon,authenticated;
grant usage on schema vault_internal to authenticated;
grant execute on function vault_internal.undo_card(uuid) to authenticated;
create function public.undo_card_change(change_id uuid) returns void
language sql security invoker set search_path='' as $$select vault_internal.undo_card(change_id)$$;
revoke all on function public.undo_card_change(uuid) from public,anon;
grant execute on function public.undo_card_change(uuid) to authenticated;

create function public.checked_bulk_update(card_ids uuid[],changes jsonb,target_binder_id uuid,expected_versions jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
begin
  if cardinality(card_ids)>500 or auth.uid() is null then raise exception 'Invalid selection.'; end if;
  perform id from public.cards where user_id=auth.uid() and id=any(card_ids) order by id for update;
  if exists(select from public.cards where user_id=auth.uid() and id=any(card_ids)
    and updated_at is distinct from (expected_versions->>id::text)::timestamptz)
  then raise exception 'A selected card changed. Refresh and review the selection again.'; end if;
  return public.bulk_update_cards(card_ids,changes,target_binder_id);
end $$;
revoke all on function public.checked_bulk_update(uuid[],jsonb,uuid,jsonb) from public,anon;
grant execute on function public.checked_bulk_update(uuid[],jsonb,uuid,jsonb) to authenticated;
select cron.schedule('vault-expire-history','45 4 * * *','select vault_internal.expire_cards()');

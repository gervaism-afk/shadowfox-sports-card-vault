-- Status is operational metadata, separate from the data being protected.
create schema if not exists vault_internal;
create table vault_internal.backup_runs (
 id uuid primary key, started timestamptz not null default now(),
 finished timestamptz, state text not null default 'running',
 photos integer, records integer, bytes bigint, stage text
);
revoke all on vault_internal.backup_runs from public,anon,authenticated;

create function public.vault_backup_control(action text, run_id uuid default null,
 phase text default null, photo_count int default null, row_count_total int default null, stored_bytes bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if action='start' then
   perform pg_advisory_xact_lock(196531023);
   update vault_internal.backup_runs set state='failed',stage='timeout',finished=now()
     where state='running' and started < now()-interval '6 minutes';
   if exists(select from vault_internal.backup_runs where state='running' or
    (state='complete' and started >= date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')) then
     return 'false'::jsonb;
   end if;
   insert into vault_internal.backup_runs(id) values(run_id);
   return 'true'::jsonb;
 elsif action in ('failed','complete') then
   update vault_internal.backup_runs set state=action,finished=now(),stage=phase,
    photos=photo_count,records=row_count_total,bytes=stored_bytes where id=run_id and state='running';
   if not found then raise exception 'Inactive backup'; end if;
 elsif action <> 'status' then raise exception 'Unknown action';
 end if;
 return jsonb_build_object(
  'latest',(select to_jsonb(r)-'id' from vault_internal.backup_runs r order by started desc limit 1),
  'good',(select to_jsonb(r)-'id' from vault_internal.backup_runs r where state='complete' order by started desc limit 1));
end $$;

-- One consistent read. Keep numeric values as Postgres JSON text during transport.
create function public.vault_backup_export() returns text language sql stable security definer set search_path='' as $$
 select json_build_object('at',now(),'tables',json_build_object(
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
revoke all on function public.vault_backup_control(text,uuid,text,int,int,bigint),public.vault_backup_export() from public,anon,authenticated;
grant execute on function public.vault_backup_control(text,uuid,text,int,int,bigint),public.vault_backup_export() to service_role;


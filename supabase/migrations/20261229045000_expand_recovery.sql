-- Extend the existing service-only export. Exclude sender secrets, diagnostic counters and operational run locks.
create or replace function public.vault_backup_export() returns text language sql stable security definer set search_path='' as $$
 select json_build_object('at',now(),'tables',json_build_object(
    'beta_settings',array(select row_to_json(r) from vault_internal.beta_settings r),
    'beta_invites',array(select row_to_json(r) from vault_internal.beta_invites r),
    'beta_reports',array(select row_to_json(r) from vault_internal.beta_reports r),
    'beta_mail',array(select row_to_json(r) from vault_internal.beta_mail r),
    'support_requests',array(select row_to_json(r) from vault_internal.support_requests r),
    'incidents',array(select row_to_json(r) from vault_internal.incidents r),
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
revoke all on function public.vault_backup_export() from public,anon,authenticated;
grant execute on function public.vault_backup_export() to service_role;

-- Only the backup worker can check object versions. No second account or collection export.
create function public.vault_backup_photo_versions() returns json
language sql stable security definer set search_path='' as $$
  select coalesce(json_agg(json_build_object('name',name,'version',version,'etag',metadata->>'eTag')), '[]'::json)
  from storage.objects where bucket_id='card-images';
$$;
revoke all on function public.vault_backup_photo_versions() from public,anon,authenticated;
grant execute on function public.vault_backup_photo_versions() to service_role;

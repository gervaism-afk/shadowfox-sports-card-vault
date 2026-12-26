-- Roll out the authenticated reader before turning off public downloads.
update storage.buckets set public=false, file_size_limit=12582912,
  allowed_mime_types=array['image/jpeg','image/png','image/webp']::text[]
where id='card-images';

alter policy "users read own card images" on storage.objects to authenticated;
alter policy "users insert own card images" on storage.objects to authenticated;
alter policy "users update own card images" on storage.objects to authenticated;
alter policy "users delete own card images" on storage.objects to authenticated;


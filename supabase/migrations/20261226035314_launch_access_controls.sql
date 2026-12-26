-- The live admin UI uses server-only endpoints with verified role checks.
revoke execute on function public.is_admin(uuid), public.admin_dashboard(), public.admin_users_overview()
  from public, anon, authenticated;
revoke all on table public.cards from public, anon;
revoke truncate, trigger, references on table public.cards, public.site_content from public, anon, authenticated;
revoke insert, update, delete on table public.site_content from public, anon, authenticated;
grant select on public.site_content to anon,authenticated;
-- Anonymous callers never need access to the collection schema.
revoke create on schema public from public, anon, authenticated;


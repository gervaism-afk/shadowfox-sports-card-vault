-- Only the four manual enrollments from the original batch receive this notice.
alter table vault_internal.beta_periods add column welcome_pending boolean default false;
update vault_internal.beta_periods set welcome_pending=true
where ended is null and joined between timestamptz '2026-12-29 19:47:55.916950+00'
 and timestamptz '2026-12-29 19:47:55.943702+00';

create function public.beta_welcome(dismiss boolean default false)
returns boolean language plpgsql security definer set search_path='' as $$
declare viewer uuid := auth.uid();
begin
 if not exists(select from public.profiles where id=viewer and role='user') then return false; end if;
 if dismiss then
   update vault_internal.beta_periods set welcome_pending=false
   where collector=viewer and ended is null and welcome_pending;
   return false;
 end if;
 return exists(select from vault_internal.beta_periods where collector=viewer and ended is null and welcome_pending);
end $$;
revoke all on function public.beta_welcome(boolean) from public,anon;
grant execute on function public.beta_welcome(boolean) to authenticated;

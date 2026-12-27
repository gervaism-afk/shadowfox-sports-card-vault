-- Registration enforcement belongs on account creation, including direct Auth signups.
create table vault_internal.beta_settings (
 singleton boolean primary key default true check(singleton),
 mode text not null check(mode in ('open','invite','closed'))
);
insert into vault_internal.beta_settings(mode) values ('open');
create table vault_internal.beta_invites (
 code text primary key default replace(gen_random_uuid()::text,'-',''),
 created timestamptz not null default now(),
 expires timestamptz not null default now()+interval '14 days',
 redeemed timestamptz,
 revoked timestamptz,
 collector uuid references auth.users(id) on delete set null deferrable initially deferred
);
create table vault_internal.beta_reports (
 id uuid primary key default gen_random_uuid(),
 author uuid not null references auth.users(id) on delete cascade,
 created timestamptz not null default now(),
 kind text not null check(kind in ('bug','feedback')),
 subject text not null check(length(subject) between 3 and 100),
 details text not null check(length(details) between 10 and 2500),
 device text not null check(length(device)<=100),
 status text not null default 'New' check(status in ('New','In review','Resolved'))
);
create index beta_reports_author on vault_internal.beta_reports(author,created desc);
revoke all on vault_internal.beta_settings,vault_internal.beta_invites,vault_internal.beta_reports from public,anon,authenticated;

create function public.beta_registration(invitation text default '') returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('mode',mode,'valid',mode='open' or (mode='invite' and exists(
   select from vault_internal.beta_invites where code=lower(trim(invitation))
   and redeemed is null and revoked is null and expires>now())))
 from vault_internal.beta_settings where singleton
$$;
revoke all on function public.beta_registration(text) from public;
grant execute on function public.beta_registration(text) to anon,authenticated;

create function vault_internal.check_beta_signup() returns trigger
language plpgsql security definer set search_path='' as $$
declare gate text; invitation text:=lower(trim(new.raw_user_meta_data->>'beta_code'));
begin
 select mode into strict gate from vault_internal.beta_settings where singleton for share;
 if gate='closed' then raise exception 'Registration paused'; end if;
 if gate='invite' then
   update vault_internal.beta_invites set redeemed=now(),collector=new.id
    where code=invitation and redeemed is null and revoked is null and expires>now();
   if not found then raise exception 'Invitation unavailable'; end if;
 end if;
 if new.raw_user_meta_data ? 'beta_code' then
   new.raw_user_meta_data:=new.raw_user_meta_data-'beta_code';
 end if;
 return new;
end $$;
revoke all on function vault_internal.check_beta_signup() from public,anon,authenticated;
create trigger vault_beta_signup before insert on auth.users for each row execute function vault_internal.check_beta_signup();

create function public.beta_admin(action text default 'list', payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare issued text;
begin
 if not exists(select from public.profiles where id=auth.uid() and role='admin') then
   raise exception 'Administrator required' using errcode='42501';
 end if;
 case action
 when 'mode' then
   update vault_internal.beta_settings set mode=payload->>'mode' where singleton and mode=payload->>'previous';
   if not found then raise exception 'Registration changed. Refresh to continue.'; end if;
 when 'issue' then
   insert into vault_internal.beta_invites default values returning code into issued;
 when 'revoke' then
   update vault_internal.beta_invites set revoked=now() where code=payload->>'code' and redeemed is null and revoked is null;
   if not found then raise exception 'Invitation already changed'; end if;
 when 'status' then
   update vault_internal.beta_reports set status=payload->>'status' where id=(payload->>'id')::uuid and status=payload->>'previous';
   if not found then raise exception 'Report already changed'; end if;
 when 'list' then null;
 else raise exception 'Invalid action';
 end case;
 return jsonb_build_object('issued',issued,'mode',(select mode from vault_internal.beta_settings),
 'invites',coalesce((select jsonb_agg(i order by i.created desc) from (
   select c.code,c.created,c.expires,c.redeemed,c.revoked,p.username
   from vault_internal.beta_invites c left join public.profiles p on p.id=c.collector
 ) i),'[]'::jsonb),
 'reports',coalesce((select jsonb_agg(r order by r.created desc) from (
   select b.id,b.created,b.kind,b.subject,b.details,b.device,b.status,p.username
   from vault_internal.beta_reports b left join public.profiles p on p.id=b.author
 ) r),'[]'::jsonb));
end $$;

create function public.beta_reports(submission jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null then raise exception 'Sign in required'; end if;
 if submission is not null then
   perform pg_advisory_xact_lock(hashtext(actor::text));
   if (select count(*) from vault_internal.beta_reports where author=actor and created>now()-interval '1 hour')>=5 then
     raise exception 'Report limit reached';
   end if;
   insert into vault_internal.beta_reports(author,kind,subject,details,device)
   values(actor,submission->>'kind',trim(submission->>'subject'),trim(submission->>'details'),trim(coalesce(submission->>'device','')));
 end if;
 return coalesce((select jsonb_agg(r order by r.created desc) from (
   select id,created,kind,subject,details,device,status from vault_internal.beta_reports where author=actor
 ) r),'[]'::jsonb);
end $$;
revoke all on function public.beta_admin(text,jsonb),public.beta_reports(jsonb) from public,anon;
grant execute on function public.beta_admin(text,jsonb),public.beta_reports(jsonb) to authenticated;

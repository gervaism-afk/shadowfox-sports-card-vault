-- Private operational data. Only the server's verified admin route may call this RPC.
create table vault_internal.beta_mail (
 code text primary key references vault_internal.beta_invites(code) on delete cascade,
 tester text not null check(length(tester) between 1 and 80),
 email text not null check(length(email) between 3 and 254),
 attempt uuid not null default gen_random_uuid(),
 started timestamptz not null default now(),
 state text not null check(state in ('sending','sent','failed','unknown'))
);
create table vault_internal.beta_sender (
 singleton boolean primary key default true check(singleton),
 sealed text not null
);
revoke all on vault_internal.beta_mail,vault_internal.beta_sender from public,anon,authenticated;
create function public.beta_mail(operation text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 token text:=payload->>'code';
 address text:=lower(trim(payload->>'email'));
 deadline timestamptz;
 task uuid;
begin
 case operation
 when 'sender' then
   return jsonb_build_object('sealed',(select sealed from vault_internal.beta_sender));
 when 'configure' then
   insert into vault_internal.beta_sender(sealed) values(payload->>'sealed')
   on conflict(singleton) do update set sealed=excluded.sealed;
 when 'disconnect' then
   delete from vault_internal.beta_sender;
 when 'list' then
   return coalesce((select jsonb_agg(m) from (
     select code,tester,email,started,case when state='sending' and started<now()-interval '2 minutes'
       then 'unknown' else state end as state from vault_internal.beta_mail
   ) m),'[]'::jsonb);
 when 'reserve' then
   perform pg_advisory_xact_lock(hashtext('beta_mail'));
   if not exists(select from vault_internal.beta_settings where mode='invite') then
     return '{"error":"mode"}';
   end if;
   select expires into deadline from vault_internal.beta_invites where code=token
     and redeemed is null and revoked is null and expires>now() for update;
   if not found then return '{"error":"inactive"}'; end if;
   if exists(select from vault_internal.beta_mail m join vault_internal.beta_invites i using(code)
     where m.state<>'failed' and (m.code=token or (m.email=address and i.revoked is null and i.expires>now()))) then
     return '{"error":"duplicate"}';
   end if;
   if (select count(*) from vault_internal.beta_mail where started>now()-interval '1 hour')>=50 then
     return '{"error":"limit"}';
   end if;
   insert into vault_internal.beta_mail(code,tester,email,state)
   values(token,trim(payload->>'tester'),address,'sending')
   on conflict(code) do update set tester=excluded.tester,email=excluded.email,
     state='sending',started=now(),attempt=excluded.attempt
   returning attempt into task;
   return jsonb_build_object('attempt',task,'expires',deadline);
 when 'finish' then
   update vault_internal.beta_mail set state=payload->>'state'
   where code=token and attempt=(payload->>'attempt')::uuid and state='sending'
     and payload->>'state' in ('sent','failed','unknown');
   if not found then raise exception 'Invalid delivery state'; end if;
 else raise exception 'Unknown operation';
 end case;
 return '{"ok":true}';
end $$;
revoke all on function public.beta_mail(text,jsonb) from public,anon,authenticated;
grant execute on function public.beta_mail(text,jsonb) to service_role;

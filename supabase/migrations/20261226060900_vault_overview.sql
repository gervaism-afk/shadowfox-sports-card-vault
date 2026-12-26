-- One snapshot for the overview. Preserve owner RLS and deterministic ordering.
create function public.vault_overview() returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'entries',count(*),
    'total',coalesce(sum(quantity),0),
    'valued',count(*) filter(where estimated_value_cad>0),
    'value',coalesce(sum(quantity*estimated_value_cad),0),
    'recent',array(select to_jsonb(c) from public.cards c
      where c.user_id=(select auth.uid())
      order by c.created_at desc,c.id limit 6)
  ) from public.cards where user_id=(select auth.uid())
$$;
revoke all on function public.vault_overview() from public,anon;
grant execute on function public.vault_overview() to authenticated;

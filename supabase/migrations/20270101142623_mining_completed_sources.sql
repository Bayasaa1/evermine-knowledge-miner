-- Record the function already applied on the isolated Evermind project.
-- Security invoker preserves RLS for authenticated calls; the owner must match.
create or replace function public.mining_completed_sources(
  p_owner uuid, p_project uuid, p_persona uuid, p_urls text[]
) returns table(url text, vault_id uuid)
language plpgsql stable security invoker set search_path to ''
as $function$
begin
  if cardinality(p_urls) not between 1 and 40 or p_owner is null
    or p_project is null or p_persona is null or p_urls is null then
    raise exception 'Invalid mining scope' using errcode = '22023';
  end if;
  if current_user = 'authenticated' and auth.uid() is distinct from p_owner then
    raise exception 'Invalid mining owner' using errcode = '42501';
  end if;
  return query
    select u.source_url, matched.id
    from (select distinct unnest(p_urls) as source_url) u
    cross join lateral (
      with candidates as materialized (
        select v.id, v.project_id, v.persona_id, v.created_at, v.payload->>'status' as state
        from public.mind_vaults v
        where v.user_id = p_owner and v.kind = 'mine'
          and v.payload->'source'->>'url' = u.source_url
      )
      select c.id from candidates c
      join public.mind_vaults done on done.id = c.id
      where c.project_id = p_project and c.persona_id = p_persona
        and c.state = 'mined' and done.payload->>'result' is not null
      order by c.created_at, c.id limit 1
    ) matched;
end;
$function$;
revoke all on function public.mining_completed_sources(uuid,uuid,uuid,text[]) from public, anon;
grant execute on function public.mining_completed_sources(uuid,uuid,uuid,text[]) to authenticated, service_role;

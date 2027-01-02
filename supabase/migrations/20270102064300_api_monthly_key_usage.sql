-- Read-only account-scoped budget estimate; does not edit keys or historical usage.
create or replace function public.api_monthly_key_usage(p_owner uuid,p_keys uuid[])
returns table(key_id uuid,estimated_cost numeric,calls bigint)
language plpgsql stable security invoker set search_path to ''
as $function$
begin
 if p_owner is null or p_keys is null or cardinality(p_keys)>1000 then
   raise exception 'Invalid usage scope' using errcode='22023';
 end if;
 if current_user='authenticated' and auth.uid() is distinct from p_owner then
   raise exception 'Invalid usage owner' using errcode='42501';
 end if;
 return query select k.id, coalesce(sum(e.estimated_cost_usd),0)::numeric,count(e.id)
 from public.user_ai_keys k
 left join public.ai_usage_events e on e.user_id=p_owner and e.key_id=k.id
  and e.created_at >= (date_trunc('month', now() at time zone 'UTC') at time zone 'UTC')
 where k.user_id=p_owner and k.id=any(p_keys)
 group by k.id;
end;
$function$;
revoke all on function public.api_monthly_key_usage(uuid,uuid[]) from public,anon;
grant execute on function public.api_monthly_key_usage(uuid,uuid[]) to authenticated,service_role;

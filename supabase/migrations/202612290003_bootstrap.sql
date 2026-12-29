create function public.bootstrap_business(p_business_id uuid,p_user_id uuid,p_name text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if length(trim(p_name))<1 then raise exception 'business_name_required';end if;
  insert into public.businesses(id,name) values(p_business_id,p_name);
  insert into public.memberships(business_id,user_id,role) values(p_business_id,p_user_id,'owner');
end $$;
revoke all on function public.bootstrap_business(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.bootstrap_business(uuid,uuid,text) to service_role;

-- BELANJA is a daily budget, while payments record the actual cash spent.
-- Fixed installments, attendance wages and outlet deductions keep their caps.
begin;
do $migration$
declare definition text;
 old_guard text := 'having sum(p.amount)>c.amount) then raise exception ''recurring_overpayment''; end if;';
 new_guard text := 'having sum(p.amount)>c.amount and not exists(select 1 from public.recurring_rules r where r.business_id=c.business_id and r.id=c.rule_id and r.code=''owner-20261229-belanja'' and r.method=''cash'' and coalesce((r.record->>''ongoing'')::boolean,false) and not coalesce((r.record->>''attendanceRequired'')::boolean,false) and r.debt_id is null)) then raise exception ''recurring_overpayment''; end if;';
begin
 select pg_get_functiondef('public.commit_business_delivery_v9(uuid,uuid,bigint,jsonb)'::regprocedure) into definition;
 if position(old_guard in definition)=0 then raise exception 'expected_migration_9_payment_guard_not_found'; end if;
 execute replace(definition,old_guard,new_guard);
end $migration$;
revoke all on function public.commit_business_delivery_v9(uuid,uuid,bigint,jsonb) from public,anon,authenticated,service_role;
alter function public.read_business(uuid,uuid) rename to read_business_before_actual_belanja;
revoke all on function public.read_business_before_actual_belanja(uuid,uuid) from public,anon,authenticated,service_role;
create function public.read_business(p_business_id uuid,p_actor_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 return public.read_business_before_actual_belanja(p_business_id,p_actor_id)||jsonb_build_object('actualBelanjaPayments',true);
end $$;
revoke all on function public.read_business(uuid,uuid) from public,anon,authenticated;
grant execute on function public.read_business(uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;

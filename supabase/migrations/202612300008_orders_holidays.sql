-- Additional orders and explicitly selected holiday schedule exceptions.
-- Existing financial records and their RPC validation remain intact.
begin;
create table public.customer_orders (
 id uuid primary key, business_id uuid not null references public.businesses(id), ordinal integer not null,
 record jsonb not null check(record->>'id'=id::text), unique(business_id,id),
 kind text generated always as(record->>'kind') stored not null check(kind in ('outlet','direct')),
 outlet_id uuid generated always as(nullif(record->>'outletId','')::uuid) stored,
 status text generated always as(record->>'status') stored not null check(status in ('open','cancelled')),
 foreign key(business_id,outlet_id) references public.outlets(business_id,id),
 check((kind='outlet' and outlet_id is not null) or (kind='direct' and length(trim(record->>'customer'))>0)),
 check(jsonb_array_length(record->'lines') between 1 and 50),
 check((record->>'dueDate')::date >= (record->>'date')::date)
);
create index customer_orders_business_idx on public.customer_orders(business_id,ordinal);
create table public.customer_order_lines (
 business_id uuid not null, order_id uuid not null, product_id uuid not null,
 qty bigint not null check(qty>0), price bigint not null check(price>=0), primary key(business_id,order_id,product_id),
 foreign key(business_id,order_id) references public.customer_orders(business_id,id),
 foreign key(business_id,product_id) references public.products(business_id,id)
);
create table public.business_holidays (
 id uuid primary key, business_id uuid not null references public.businesses(id), ordinal integer not null,
 record jsonb not null check(record->>
 'id'=id::text), unique(business_id,id),
 starts_on text generated always as(record->>'from') stored not null,
 ends_on text generated always as(record->>'to') stored not null,
 status text generated always as(record->>'status') stored not null check(status in ('active','cancelled')),
 check(ends_on::date between starts_on::date and starts_on::date+365),
 check(length(trim(record->>'reason'))>0 and jsonb_typeof(record->'skippedRuleIds')='array')
);
create index business_holidays_business_idx on public.business_holidays(business_id,ordinal);
create table public.holiday_skips (
 business_id uuid not null, holiday_id uuid not null, rule_id uuid not null, primary key(business_id,holiday_id,rule_id),
 foreign key(business_id,holiday_id) references public.business_holidays(business_id,id),
 foreign key(business_id,rule_id) references public.recurring_rules(business_id,id)
);
alter table public.distributions add column order_id uuid generated always as(nullif(record->>'orderId','')::uuid) stored;
alter table public.distributions add constraint distribution_order_business_fk foreign key(business_id,order_id) references public.customer_orders(business_id,id) deferrable initially deferred;
alter table public.sales add column order_id uuid generated always as(nullif(record->>'orderId','')::uuid) stored;
alter table public.sales add constraint sale_order_business_fk foreign key(business_id,order_id) references public.customer_orders(business_id,id) deferrable initially deferred;
create index distributions_order_idx on public.distributions(business_id,order_id) where order_id is not null;
create index sales_order_idx on public.sales(business_id,order_id) where order_id is not null;
do $$ declare t text; begin
 foreach t in array array['customer_orders','customer_order_lines','business_holidays','holiday_skips'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('create policy %I on public.%I for select to authenticated using(public.has_membership(business_id,false))',t||'_read',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;

-- Wrap, rather than duplicate, the existing financial posting implementation.
alter function public.read_business(uuid,uuid) rename to read_business_before_orders;
alter function public.commit_business(uuid,uuid,bigint,jsonb) rename to commit_business_before_orders;
revoke all on function public.read_business_before_orders(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.commit_business_before_orders(uuid,uuid,bigint,jsonb) from public,anon,authenticated,service_role;
create function public.read_business(p_business_id uuid,p_actor_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 result=public.read_business_before_orders(p_business_id,p_actor_id);
 return result||jsonb_build_object(
  'orders',(select coalesce(jsonb_agg(record order by ordinal),'[]'::jsonb) from public.customer_orders where business_id=p_business_id),
  'holidays',(select coalesce(jsonb_agg(record order by ordinal),'[]'::jsonb) from public.business_holidays where business_id=p_business_id));
end $$;
create function public.commit_business(p_business_id uuid,p_actor_id uuid,p_revision bigint,p_state jsonb) returns void language plpgsql security definer set search_path='' as $$
declare pair jsonb; item jsonb; old_record jsonb; idx integer; member_role text; op_type text; wrong_tenant boolean;
begin
 select role into member_role from public.memberships where business_id=p_business_id and user_id=p_actor_id;
 if member_role is null then raise exception 'business_access_denied'; end if;
 op_type=p_state->'operations'->-1->>'type';
 if member_role<>'owner' and op_type in ('holiday','holidayCancel') then raise exception 'owner_required'; end if;
 if jsonb_typeof(p_state->'orders') is distinct from 'array' or jsonb_typeof(p_state->'holidays') is distinct from 'array' then raise exception 'orders_holidays_migration_required'; end if;
 perform public.commit_business_before_orders(p_business_id,p_actor_id,p_revision,p_state);
 for pair in select value from jsonb_array_elements('[["orders","customer_orders"],["holidays","business_holidays"]]'::jsonb) loop
  if exists(select 1 from jsonb_array_elements(p_state->(pair->>0)) a group by a->>'id' having count(*)>1) then raise exception 'duplicate_collection_id'; end if;
  execute format('select record from public.%I where business_id=$1 and not exists(select 1 from jsonb_array_elements($2) a where a->>''id''=id::text) limit 1',pair->>1) into old_record using p_business_id,p_state->(pair->>0);
  if old_record is not null then raise exception 'posted_records_cannot_be_deleted'; end if;
  idx=0;
  for item in select value from jsonb_array_elements(p_state->(pair->>0)) loop
   execute format('select exists(select 1 from public.%I where id=$1 and business_id<>$2)',pair->>1) into wrong_tenant using (item->>'id')::uuid,p_business_id;
   if wrong_tenant then raise exception 'business_access_denied'; end if;
   old_record=null;
   execute format('select record from public.%I where id=$1 and business_id=$2',pair->>1) into old_record using (item->>'id')::uuid,p_business_id;
   if pair->>0='holidays' and old_record is distinct from item and member_role<>'owner' then raise exception 'owner_required'; end if;
   if pair->>0='holidays' and old_record is distinct from item and exists(select 1 from public.reporting_days p where p.business_id=p_business_id and p.record->>'status'='locked' and (p.record->>'date' between item->>'from' and item->>'to' or p.record->>'date' between old_record->>'from' and old_record->>'to')) then raise exception 'holiday_period_locked'; end if;
   if pair->>0='orders' and old_record is not null and old_record is distinct from item then
    if old_record->>'status'='cancelled' then raise exception 'cancelled_order_immutable'; end if;
    if (old_record-array['status','cancelledOn','cancelReason']) is distinct from (item-array['status','cancelledOn','cancelReason']) and
     (exists(select 1 from public.distributions where business_id=p_business_id and order_id=(item->>'id')::uuid) or exists(select 1 from public.sales where business_id=p_business_id and order_id=(item->>'id')::uuid)) then raise exception 'fulfilled_order_immutable'; end if;
   end if;
   execute format('insert into public.%I(id,business_id,ordinal,record) values($1,$2,$3,$4) on conflict(id) do update set record=excluded.record,ordinal=excluded.ordinal where %I.business_id=excluded.business_id',pair->>1,pair->>1) using (item->>'id')::uuid,p_business_id,idx,item;
   idx=idx+1;
  end loop;
 end loop;
 delete from public.customer_order_lines where business_id=p_business_id;
 insert into public.customer_order_lines select p_business_id,o.id,(l->>'productId')::uuid,(l->>'qty')::bigint,(l->>'price')::bigint from public.customer_orders o cross join lateral jsonb_array_elements(o.record->'lines') l where o.business_id=p_business_id;
 delete from public.holiday_skips where business_id=p_business_id;
 insert into public.holiday_skips select p_business_id,h.id,r::uuid from public.business_holidays h cross join lateral jsonb_array_elements_text(h.record->'skippedRuleIds') r where h.business_id=p_business_id;
 if exists(select 1 from public.business_holidays a join public.business_holidays b on a.business_id=b.business_id and a.id<b.id and a.starts_on<=b.ends_on and a.ends_on>=b.starts_on where a.business_id=p_business_id and a.status='active' and b.status='active') then raise exception 'holiday_overlap'; end if;
 if exists(select 1 from public.business_holidays h join public.holiday_skips hs on hs.business_id=h.business_id and hs.holiday_id=h.id join public.recurring_charges c on c.business_id=h.business_id and c.rule_id=hs.rule_id and c.business_date between h.starts_on and h.ends_on join public.recurring_payments p on p.business_id=c.business_id and p.charge_id=c.id where h.business_id=p_business_id and h.status='active') then raise exception 'paid_obligation_cannot_be_skipped'; end if;
 if exists(select 1 from public.distributions d join public.customer_orders o on o.business_id=d.business_id and o.id=d.order_id cross join lateral jsonb_array_elements(d.record->'lines') l join public.production_outputs lot on lot.business_id=d.business_id and lot.id=(l->>'lotId')::uuid left join public.customer_order_lines ol on ol.business_id=o.business_id and ol.order_id=o.id and ol.product_id=(lot.record->>'productId')::uuid where d.business_id=p_business_id and (o.kind<>'outlet' or o.record->>'fulfillment'='sale' or d.outlet_id<>o.outlet_id or ol.product_id is null or (l->>'price')::bigint<>ol.price)) then raise exception 'order_delivery_mismatch'; end if;
 if exists(select 1 from public.sales s join public.customer_orders o on o.business_id=s.business_id and o.id=s.order_id left join public.customer_order_lines ol on ol.business_id=o.business_id and ol.order_id=o.id and ol.product_id=(s.record->>'productId')::uuid where s.business_id=p_business_id and ((o.kind<>'direct' and o.record->>'fulfillment' is distinct from 'sale') or (o.kind='outlet' and s.outlet_id<>o.outlet_id) or ol.product_id is null or (s.record->>'price')::bigint<>ol.price)) then raise exception 'order_sale_mismatch'; end if;
 if exists(select 1 from public.customer_order_lines ol where ol.business_id=p_business_id and ol.qty <
  coalesce((select sum((l->>'qty')::bigint) from public.distributions d cross join lateral jsonb_array_elements(d.record->'lines') l join public.production_outputs lot on lot.business_id=d.business_id and lot.id=(l->>'lotId')::uuid where d.business_id=ol.business_id and d.order_id=ol.order_id and (lot.record->>'productId')::uuid=ol.product_id),0)+
  coalesce((select sum((s.record->>'qty')::bigint) from public.sales s where s.business_id=ol.business_id and s.order_id=ol.order_id and (s.record->>'productId')::uuid=ol.product_id),0)) then raise exception 'order_overfulfilled'; end if;
 if exists(select 1 from public.customer_order_lines ol join public.customer_orders o on o.business_id=ol.business_id and o.id=ol.order_id where ol.business_id=p_business_id and o.record->>'fulfillment'='sale' and exists(select 1 from public.sales sold where sold.business_id=o.business_id and sold.order_id=o.id) and ol.qty <> coalesce((select sum((s.record->>'qty')::bigint) from public.sales s where s.business_id=ol.business_id and s.order_id=ol.order_id and (s.record->>'productId')::uuid=ol.product_id),0)) then raise exception 'firm_order_incomplete'; end if;
end $$;
revoke all on function public.read_business(uuid,uuid) from public,anon,authenticated;
revoke all on function public.commit_business(uuid,uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.read_business(uuid,uuid) to service_role;
grant execute on function public.commit_business(uuid,uuid,bigint,jsonb) to service_role;
notify pgrst,'reload schema';
commit;

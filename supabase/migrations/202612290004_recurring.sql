-- Recurring owner commitments and non-cash outlet deductions. No default financial transactions.
begin;
create table public.recurring_rules(id uuid primary key,business_id uuid not null references public.businesses(id),ordinal integer not null,record jsonb not null check(record->>'id'=id::text),unique(business_id,id),code text generated always as(record->>'code') stored not null, amount bigint generated always as((record->>'amount')::bigint) stored check(amount>0), method text generated always as(record->>'method') stored check(method in ('cash','outlet_offset')), unique(business_id,code));
create index recurring_rules_business_idx on public.recurring_rules(business_id,ordinal);
alter table public.recurring_rules enable row level security;
create policy recurring_rules_read on public.recurring_rules for select to authenticated using(public.has_membership(business_id,true) or (public.has_membership(business_id) and method='outlet_offset'));
grant select on public.recurring_rules to authenticated;grant all on public.recurring_rules to service_role;
create table public.recurring_charges(id uuid primary key,business_id uuid not null references public.businesses(id),ordinal integer not null,record jsonb not null check(record->>'id'=id::text),unique(business_id,id),rule_id uuid generated always as((record->>'ruleId')::uuid) stored not null, business_date text generated always as(record->>'date') stored not null, amount bigint generated always as((record->>'amount')::bigint) stored check(amount>0), foreign key(business_id,rule_id) references public.recurring_rules(business_id,id), unique(business_id,rule_id,business_date));
create index recurring_charges_business_idx on public.recurring_charges(business_id,ordinal);
alter table public.recurring_charges enable row level security;
create policy recurring_charges_read on public.recurring_charges for select to authenticated using(public.has_membership(business_id,true));
grant select on public.recurring_charges to authenticated;grant all on public.recurring_charges to service_role;
create trigger immutable_recurring_charges before update on public.recurring_charges for each row execute function public.immutable_posted_record();
create table public.recurring_payments(id uuid primary key,business_id uuid not null references public.businesses(id),ordinal integer not null,record jsonb not null check(record->>'id'=id::text),unique(business_id,id),charge_id uuid generated always as((record->>'chargeId')::uuid) stored not null, rule_id uuid generated always as((record->>'ruleId')::uuid) stored not null, source_id uuid generated always as((record->>'source')::uuid) stored not null, amount bigint generated always as((record->>'amount')::bigint) stored check(amount>0), method text generated always as(record->>'method') stored check(method in ('cash','outlet_offset')), classification text generated always as(record->>'classification') stored check(classification in ('unclassified','expense','withdrawal')), foreign key(business_id,charge_id) references public.recurring_charges(business_id,id), foreign key(business_id,rule_id) references public.recurring_rules(business_id,id));
create index recurring_payments_business_idx on public.recurring_payments(business_id,ordinal);
alter table public.recurring_payments enable row level security;
create policy recurring_payments_read on public.recurring_payments for select to authenticated using(public.has_membership(business_id,true) or (public.has_membership(business_id) and method='outlet_offset'));
grant select on public.recurring_payments to authenticated;grant all on public.recurring_payments to service_role;
create trigger immutable_recurring_payments before update on public.recurring_payments for each row execute function public.immutable_posted_record();
create table public.attendance_records(id uuid primary key,business_id uuid not null references public.businesses(id),ordinal integer not null,record jsonb not null check(record->>'id'=id::text),unique(business_id,id),rule_id uuid generated always as((record->>'ruleId')::uuid) stored not null, business_date text generated always as(record->>'date') stored not null, status text generated always as(record->>'status') stored check(status in ('present','absent')), foreign key(business_id,rule_id) references public.recurring_rules(business_id,id), unique(business_id,rule_id,business_date));
create index attendance_records_business_idx on public.attendance_records(business_id,ordinal);
alter table public.attendance_records enable row level security;
create policy attendance_records_read on public.attendance_records for select to authenticated using(public.has_membership(business_id,true));
grant select on public.attendance_records to authenticated;grant all on public.attendance_records to service_role;
create table public.outlet_offsets(id uuid primary key,business_id uuid not null references public.businesses(id),ordinal integer not null,record jsonb not null check(record->>'id'=id::text),unique(business_id,id),payment_id uuid generated always as((record->>'paymentId')::uuid) stored not null, outlet_id uuid generated always as((record->>'outletId')::uuid) stored not null, amount bigint generated always as((record->>'amount')::bigint) stored check(amount>0), foreign key(business_id,payment_id) references public.recurring_payments(business_id,id), foreign key(business_id,outlet_id) references public.outlets(business_id,id), unique(business_id,payment_id));
create index outlet_offsets_business_idx on public.outlet_offsets(business_id,ordinal);
alter table public.outlet_offsets enable row level security;
create policy outlet_offsets_read on public.outlet_offsets for select to authenticated using(public.has_membership(business_id,false));
grant select on public.outlet_offsets to authenticated;grant all on public.outlet_offsets to service_role;
create trigger immutable_outlet_offsets before update on public.outlet_offsets for each row execute function public.immutable_posted_record();
create table public.offset_allocations(id uuid primary key,business_id uuid not null references public.businesses(id),ordinal integer not null,record jsonb not null check(record->>'id'=id::text),unique(business_id,id),offset_id uuid generated always as((record->>'offsetId')::uuid) stored not null, sale_id uuid generated always as((record->>'saleId')::uuid) stored not null, amount bigint generated always as((record->>'amount')::bigint) stored check(amount>0), foreign key(business_id,offset_id) references public.outlet_offsets(business_id,id), foreign key(business_id,sale_id) references public.sales(business_id,id));
create index offset_allocations_business_idx on public.offset_allocations(business_id,ordinal);
alter table public.offset_allocations enable row level security;
create policy offset_allocations_read on public.offset_allocations for select to authenticated using(public.has_membership(business_id,false));
grant select on public.offset_allocations to authenticated;grant all on public.offset_allocations to service_role;
create trigger immutable_offset_allocations before update on public.offset_allocations for each row execute function public.immutable_posted_record();
create or replace function public.read_business(p_business_id uuid,p_actor_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.businesses%rowtype; result jsonb; pair jsonb; items jsonb;
begin
 if not exists(select 1 from public.memberships where business_id=p_business_id and user_id=p_actor_id) then raise exception 'business_access_denied'; end if;
 select * into strict b from public.businesses where id=p_business_id;
 result=jsonb_build_object('businessId',b.id,'businessName',b.name,'revision',b.revision,'rules',b.settings,'directSales',b.direct_sales);
 for pair in select value from jsonb_array_elements('[["products","products"],["materials","materials"],["outlets","outlets"],["accounts","accounts"],["purchases","purchases"],["batches","production_batches"],["lots","production_outputs"],["deliveries","distributions"],["reconciliations","reconciliations"],["sales","sales"],["losses","inventory_losses"],["receipts","receipts"],["allocations","receipt_allocations"],["ledger","ledger_entries"],["pockets","savings_pockets"],["debts","debts"],["debtPayments","debt_payments"],["plans","expense_plans"],["audit","audit_logs"],["operations","posting_operations"],["runs","allocation_runs"],["periods","reporting_days"],["drafts","saved_drafts"],["movements","inventory_movements"],["recurringRules","recurring_rules"],["recurringCharges","recurring_charges"],["recurringPayments","recurring_payments"],["attendance","attendance_records"],["offsets","outlet_offsets"],["offsetAllocations","offset_allocations"]]'::jsonb) loop
   execute format('select coalesce(jsonb_agg(record order by ordinal),''[]''::jsonb) from public.%I where business_id=$1',pair->>1) into items using p_business_id;
   result=result||jsonb_build_object(pair->>0,items);
 end loop;
 return result;
end $$;

create or replace function public.commit_business(p_business_id uuid,p_actor_id uuid,p_revision bigint,p_state jsonb) returns void language plpgsql security definer set search_path='' as $$
declare b public.businesses%rowtype; member_role text; pair jsonb; item jsonb; idx integer; removed boolean; new_op jsonb;
begin
 select role into member_role from public.memberships where business_id=p_business_id and user_id=p_actor_id for share;
 if member_role is null then raise exception 'business_access_denied'; end if;
 select * into strict b from public.businesses where id=p_business_id for update;
 if b.revision<>p_revision then raise exception 'revision_conflict'; end if;
 if p_state->>'businessId'<>p_business_id::text or (p_state->>'revision')::bigint<>p_revision+1 then raise exception 'invalid_revision'; end if;
 new_op=p_state->'operations'->-1;
 if new_op->>'actorId'<>p_actor_id::text then raise exception 'actor_mismatch'; end if;
 if member_role<>'owner' and new_op->>'type' in ('account','openingMaterial','openingStock','openingReceivable','pocket','debt','debtPayment','rules','priority','period','reverseCash','plan','cancelPlan','accountPolicy','recurringImport','recurringRule','recurringSettle','attendance','recurringPay') then raise exception 'owner_required'; end if;
 if exists(select 1 from public.posting_operations where business_id=p_business_id and idempotency_key=(new_op->>'key')::uuid) then raise exception 'duplicate_posting'; end if;
 for pair in select value from jsonb_array_elements('[["products","products"],["materials","materials"],["outlets","outlets"],["accounts","accounts"],["purchases","purchases"],["batches","production_batches"],["lots","production_outputs"],["deliveries","distributions"],["reconciliations","reconciliations"],["sales","sales"],["losses","inventory_losses"],["receipts","receipts"],["allocations","receipt_allocations"],["ledger","ledger_entries"],["pockets","savings_pockets"],["debts","debts"],["debtPayments","debt_payments"],["plans","expense_plans"],["audit","audit_logs"],["operations","posting_operations"],["runs","allocation_runs"],["periods","reporting_days"],["drafts","saved_drafts"],["movements","inventory_movements"],["recurringRules","recurring_rules"],["recurringCharges","recurring_charges"],["recurringPayments","recurring_payments"],["attendance","attendance_records"],["offsets","outlet_offsets"],["offsetAllocations","offset_allocations"]]'::jsonb) loop
   if jsonb_typeof(p_state->(pair->>0))<>'array' then raise exception 'invalid_collection'; end if;
   execute format('select exists(select 1 from public.%I old where business_id=$1 and not exists(select 1 from jsonb_array_elements($2) item where item->>''id''=old.id::text))',pair->>1) into removed using p_business_id,p_state->(pair->>0);
   if removed then raise exception 'posted_records_cannot_be_deleted'; end if;
   idx=0;
   for item in select value from jsonb_array_elements(p_state->(pair->>0)) loop
     execute format('insert into public.%I(id,business_id,ordinal,record) values($1,$2,$3,$4) on conflict(id) do update set record=excluded.record,ordinal=excluded.ordinal where %I.business_id=excluded.business_id',pair->>1,pair->>1) using (item->>'id')::uuid,p_business_id,idx,item;
     idx=idx+1;
   end loop;
 end loop;
 for item in select value from jsonb_array_elements(p_state->'deliveries') loop
   insert into public.distribution_lines select (l->>'id')::uuid,p_business_id,(item->>'id')::uuid,(l->>'lotId')::uuid,(l->>'qty')::bigint,(l->>'price')::bigint,(l->>'sold')::bigint,(l->>'returned')::bigint,(l->>'damaged')::bigint from jsonb_array_elements(item->'lines') l
   on conflict(id) do update set sold=excluded.sold,returned=excluded.returned,damaged=excluded.damaged;
 end loop;
 for item in select value from jsonb_array_elements(p_state->'batches') loop
   insert into public.production_inputs select p_business_id,(item->>'id')::uuid,(n-1)::integer,(l->>'materialId')::uuid,(l->>'qty')::numeric,(l->>'cost')::bigint from jsonb_array_elements(item->'inputs') with ordinality a(l,n) on conflict do nothing;
 end loop;
 for item in select value from jsonb_array_elements(p_state->'purchases') loop
   insert into public.purchase_lines select p_business_id,(item->>'id')::uuid,(n-1)::integer,(l->>'materialId')::uuid,(l->>'qty')::numeric,(l->>'amount')::bigint from jsonb_array_elements(item->'lines') with ordinality a(l,n) on conflict do nothing;
 end loop;
 for item in select value from jsonb_array_elements(p_state->'reconciliations') loop
   insert into public.reconciliation_lines select p_business_id,(item->>'id')::uuid,(l->>'lineId')::uuid,(l->>'sold')::bigint,(l->>'returned')::bigint,(l->>'damaged')::bigint,(l->>'remaining')::bigint from jsonb_array_elements(item->'lines') l on conflict do nothing;
 end loop;
 if exists(select 1 from public.accounts a left join public.ledger_entries e on e.business_id=a.business_id and e.account_id=a.id where a.business_id=p_business_id group by a.id having coalesce(sum(e.amount),0)<0) then raise exception 'negative_cash_balance'; end if;
 if exists(select 1 from public.accounts a where a.business_id=p_business_id and coalesce((select sum(amount) from public.savings_pockets where business_id=p_business_id and account_id=a.id),0)>coalesce((select sum(amount) from public.ledger_entries where business_id=p_business_id and account_id=a.id),0)) then raise exception 'pocket_exceeds_cash'; end if;
 if exists(select 1 from public.receipts r join public.receipt_allocations a on a.receipt_id=r.id where r.business_id=p_business_id group by r.id having sum(a.amount)>r.amount) then raise exception 'receipt_overallocated'; end if;
 if exists(select 1 from public.sales s join public.receipt_allocations a on a.sale_id=s.id where s.business_id=p_business_id group by s.id having sum(a.amount)>s.amount) then raise exception 'sale_overallocated'; end if;
 if exists(select 1 from public.receipt_allocations a join public.receipts r on r.id=a.receipt_id join public.sales s on s.id=a.sale_id where a.business_id=p_business_id and r.outlet_id<>s.outlet_id) then raise exception 'allocation_outlet_mismatch'; end if;
 if exists(select 1 from public.ledger_entries e where e.business_id=p_business_id and category='transfer' group by source_id having sum(amount)<>0 or count(*)<>2) then raise exception 'unbalanced_transfer'; end if;
 if exists(select 1 from public.production_outputs lot where lot.business_id=p_business_id and lot.ready+lot.disposed+coalesce((select sum(qty-sold-returned-damaged) from public.distribution_lines dl where dl.business_id=p_business_id and dl.lot_id=lot.id),0)<>lot.qty) then raise exception 'inventory_location_imbalance'; end if;

 if exists(select 1 from public.recurring_rules r where r.business_id=p_business_id and (r.record->>'ongoing')::boolean and r.record->>'status'='settled') then raise exception 'ongoing_rule_cannot_settle'; end if;
 if exists(select 1 from public.recurring_charges c join public.recurring_payments p on p.business_id=c.business_id and p.charge_id=c.id where c.business_id=p_business_id group by c.id having sum(p.amount)>c.amount) then raise exception 'recurring_overpayment'; end if;
 if exists(select 1 from public.recurring_payments p join public.recurring_charges c on c.business_id=p.business_id and c.id=p.charge_id where p.business_id=p_business_id and p.rule_id<>c.rule_id) then raise exception 'recurring_rule_mismatch'; end if;
 if exists(select 1 from public.attendance_records a join public.recurring_charges c on c.business_id=a.business_id and c.rule_id=a.rule_id and c.business_date=a.business_date join public.recurring_payments p on p.business_id=c.business_id and p.charge_id=c.id where a.business_id=p_business_id and a.status='absent') then raise exception 'absent_employee_cannot_be_paid'; end if;
 if exists(select 1 from public.outlet_offsets o join public.recurring_payments p on p.business_id=o.business_id and p.id=o.payment_id where o.business_id=p_business_id and (p.method<>'outlet_offset' or p.amount<>o.amount or p.record->>'outletId'<>o.outlet_id::text)) then raise exception 'offset_payment_mismatch'; end if;
 if exists(select 1 from public.outlet_offsets o join public.offset_allocations a on a.business_id=o.business_id and a.offset_id=o.id where o.business_id=p_business_id group by o.id having sum(a.amount)>o.amount) then raise exception 'offset_overallocated'; end if;
 if exists(select 1 from public.offset_allocations a join public.outlet_offsets o on o.business_id=a.business_id and o.id=a.offset_id join public.sales s on s.business_id=a.business_id and s.id=a.sale_id where a.business_id=p_business_id and o.outlet_id<>s.outlet_id) then raise exception 'offset_outlet_mismatch'; end if;
 if exists(select 1 from public.sales s where s.business_id=p_business_id and coalesce((select sum(amount) from public.receipt_allocations where business_id=p_business_id and sale_id=s.id),0)+coalesce((select sum(amount) from public.offset_allocations where business_id=p_business_id and sale_id=s.id),0)>s.amount) then raise exception 'sale_cash_and_offset_overallocated'; end if;
 if exists(select 1 from public.recurring_payments p where p.business_id=p_business_id and p.method='cash' and coalesce((select -sum(amount) from public.ledger_entries e where e.business_id=p_business_id and e.source_id=p.source_id and e.category='recurring_payment'),0)<>p.amount) then raise exception 'recurring_cash_mismatch'; end if;
 update public.businesses set name=p_state->>'businessName',revision=p_revision+1,settings=p_state->'rules',direct_sales=(p_state->>'directSales')::boolean where id=p_business_id;
end $$;

commit;

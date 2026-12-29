-- Confirmed calendar schedules and configurable day intervals. No financial seed.
begin;
alter table public.recurring_rules add constraint recurring_frequency_valid check(record->>'frequency' in ('daily','weekly','fortnightly','monthly','interval'));
alter table public.recurring_rules add constraint recurring_weekday_valid check(not(record ? 'weekday') or record->>'weekday' is null or (record->>'weekday')::integer between 0 and 6);
alter table public.recurring_rules add constraint recurring_monthday_valid check(not(record ? 'monthDay') or record->>'monthDay' is null or (record->>'monthDay')::integer between 1 and 31);
alter table public.recurring_rules add constraint recurring_interval_valid check(record->>'frequency'<>'interval' or coalesce((record->>'intervalDays')::integer between 1 and 366,false));
alter table public.recurring_rules add constraint recurring_month_choice check(record->>'frequency'<>'monthly' or not coalesce((record->>'monthEnd')::boolean,false) or record->>'monthDay' is null);
alter table public.recurring_rules add constraint recurring_anchor_weekday check(record->>'frequency' not in ('weekly','fortnightly') or record->>'weekday' is null or coalesce(record->>'anchorDate','')='' or extract(dow from (record->>'anchorDate')::date)::integer=(record->>'weekday')::integer);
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
 if member_role<>'owner' and new_op->>'type' in ('account','openingMaterial','openingStock','openingReceivable','pocket','debt','debtPayment','rules','priority','period','reverseCash','plan','cancelPlan','accountPolicy','recurringImport','recurringRule','recurringSettle','attendance','recurringPay','recurringOwnerSchedule') then raise exception 'owner_required'; end if;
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

import { it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";

it("the fresh-project SQL bundle applies atomically with Supabase Auth/Storage fixtures", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select null::uuid; $$; create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); create table storage.objects(id uuid,name text,bucket_id text); alter table storage.objects enable row level security; create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/'); $$;",
    );
    await db.exec(readFileSync("supabase/setup.sql", "utf8"));
    const result = await db.query<{ count: number }>(
      "select count(*)::integer as count from public.businesses",
    );
    expect(result.rows[0].count).toBe(0);
    const rules = await db.query<{ count: number }>(
      "select count(*)::integer as count from public.recurring_rules",
    );
    expect(rules.rows[0].count).toBe(0);
    const foreignKey = await db.query(
      "select conname from pg_constraint where conname='recurring_debt_business_fk'",
    );
    expect(foreignKey.rows).toHaveLength(1);
    // Recreate only the pre-retirement state in this isolated database, then
    // verify that the migration archives drafts without deleting posted history.
    await db.exec(
      "alter table public.expense_plans drop constraint expense_plans_archived_only; alter table public.saved_drafts drop constraint fund_plan_drafts_removed;",
    );
    const business = randomUUID(),
      planned = randomUUID(),
      realized = randomUUID(),
      draft = randomUUID();
    await db.query(
      "insert into public.businesses(id,name) values($1,'Migration test')",
      [business],
    );
    for (const [id, status] of [
      [planned, "planned"],
      [realized, "realized"],
    ])
      await db.query(
        "insert into public.expense_plans(id,business_id,ordinal,record) values($1,$2,0,$3::jsonb)",
        [id, business, JSON.stringify({ id, status, amount: 1000 })],
      );
    await db.query(
      "insert into public.saved_drafts(id,business_id,ordinal,record) values($1,$2,0,$3::jsonb)",
      [
        draft,
        business,
        JSON.stringify({ id: draft, kind: "plan", status: "draft" }),
      ],
    );
    await db.exec(
      readFileSync(
        "supabase/migrations/202612300007_retire_fund_plans.sql",
        "utf8",
      ),
    );
    const saved = await db.query<{ id: string; status: string }>(
      "select id,record->>'status' as status from public.expense_plans where business_id=$1",
      [business],
    );
    expect(saved.rows.find((r) => r.id === planned)?.status).toBe("cancelled");
    expect(saved.rows.find((r) => r.id === realized)?.status).toBe("realized");
    const archived = await db.query<{ status: string }>(
      "select record->>'status' as status from public.saved_drafts where id=$1",
      [draft],
    );
    expect(archived.rows[0].status).toBe("archived");
  } finally {
    await db.close();
  }
});

it("delivery edits support migration 7 and preserve the orders wrapper when migration 8 is applied later", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select null::uuid; $$;",
    );
    const files = readdirSync("supabase/migrations")
      .filter(
        (f) =>
          f.endsWith(".sql") && !f.includes("0002_") && !f.includes("0008_"),
      )
      .sort();
    for (const f of files)
      await db.exec(readFileSync(`supabase/migrations/${f}`, "utf8"));
    const u = randomUUID(),
      b = randomUUID();
    await db.query("insert into auth.users values($1)", [u]);
    await db.query("select public.bootstrap_business($1,$2,$3)", [
      b,
      u,
      "Migration order test",
    ]);
    const read = () =>
      db.query<{
        state: {
          deliveryEditing: boolean;
          orders?: unknown[];
          holidays?: unknown[];
        };
      }>("select public.read_business($1,$2) as state", [b, u]);
    expect((await read()).rows[0].state.deliveryEditing).toBe(true);
    await db.exec(
      readFileSync(
        "supabase/migrations/202612300008_orders_holidays.sql",
        "utf8",
      ),
    );
    expect((await read()).rows[0].state).toMatchObject({
      deliveryEditing: true,
      orders: [],
      holidays: [],
    });
    const privileges = await db.query<{ allowed: boolean }>(
      "select has_function_privilege('service_role','public.commit_business_before_orders(uuid,uuid,bigint,jsonb)','execute') as allowed union all select has_function_privilege('authenticated','public.commit_business_delivery_v9(uuid,uuid,bigint,jsonb)','execute') union all select has_function_privilege('anon','public.read_business_before_delivery_edits(uuid,uuid)','execute')",
    );
    expect(privileges.rows.every((r) => r.allowed === false)).toBe(true);
  } finally {
    await db.close();
  }
});

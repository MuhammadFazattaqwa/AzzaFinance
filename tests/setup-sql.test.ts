import { it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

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

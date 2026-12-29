import { requireActor, readState, publicState } from "@/lib/server/context";
import { today } from "@/lib/formatting";
import { cashTotal } from "@/lib/domain/finance";
import { parseFilter } from "@/features/reporting/service";
import { Dashboard } from "@/features/reporting/dashboard";
import { Workspace } from "@/features/workspace";
import Link from "next/link";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireActor(),
    full = await readState(actor),
    state = publicState(full, actor),
    p = await params,
    raw = await searchParams;
  const query = Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]),
  );
  let filter;
  try {
    filter = parseFilter(query, today());
  } catch (error) {
    return (
      <div className="alert alert-danger" role="alert">
        {error instanceof Error ? error.message : "Filter tanggal tidak valid."}
        <Link href="/reports">Atur ulang filter</Link>
      </div>
    );
  }
  const path = p.slug?.join("/") ?? "";
  return path ? (
    <Workspace
      state={state}
      path={path}
      query={query}
      filter={filter}
      role={actor.role}
      actualCash={cashTotal(full)}
    />
  ) : (
    <Dashboard
      state={state}
      filter={filter}
      role={actor.role}
      actualCash={cashTotal(full)}
    />
  );
}

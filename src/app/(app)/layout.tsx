import { requireActor, readState } from "@/lib/server/context";
import { remainingQty } from "@/lib/domain/finance";
import { AppShell } from "@/components/layout/app-shell";
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await requireActor(),
    s = await readState(actor);
  return (
    <AppShell
      businessName={s.businessName}
      role={actor.role}
      pending={
        s.deliveries.filter((d) => d.lines.some((l) => remainingQty(l) > 0))
          .length
      }
    >
      {children}
    </AppShell>
  );
}

import type { Metadata } from "next";
import { requireActor } from "@/lib/server/context";
import { UsageGuide } from "@/features/guide/usage-guide";

export const metadata: Metadata = { title: "Panduan penggunaan" };

export default async function GuidePage() {
  const actor = await requireActor();
  return <UsageGuide role={actor.role} />;
}

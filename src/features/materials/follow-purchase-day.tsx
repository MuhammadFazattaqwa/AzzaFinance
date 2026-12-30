"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { today } from "@/lib/formatting";

export function FollowPurchaseDay({
  date,
  enabled,
}: {
  date: string;
  enabled: boolean;
}) {
  const router = useRouter();
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      if (today() !== date) router.refresh();
    };
    const interval = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    refresh();
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [date, enabled, router]);
  return null;
}

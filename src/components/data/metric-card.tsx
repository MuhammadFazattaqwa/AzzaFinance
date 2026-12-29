import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
export function MetricCard({
  label,
  value,
  caption,
  icon,
  href,
  tone,
}: {
  label: string;
  value: string;
  caption: string;
  icon: React.ReactNode;
  href: string;
  tone?: string;
}) {
  return (
    <Link href={href} className={`metric-card ${tone ?? ""}`}>
      <div className="metric-top">
        <span>{label}</span>
        <span className="metric-icon">{icon}</span>
      </div>
      <strong>{value}</strong>
      <div className="metric-bottom">
        <span>{caption}</span>
        <ArrowUpRight size={15} />
      </div>
    </Link>
  );
}

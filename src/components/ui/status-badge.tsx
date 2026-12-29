export function StatusBadge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger" | "info";
}) {
  return (
    <span className={`badge badge-${tone}`}>
      <span aria-hidden="true" className="status-dot" />
      {children}
    </span>
  );
}

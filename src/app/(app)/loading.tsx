export default function Loading() {
  return (
    <div className="loading-page" role="status" aria-label="Memuat data usaha">
      <div className="skeleton title-skeleton" />
      <div className="metric-grid">
        {[1, 2, 3, 4].map((i) => (
          <div className="skeleton metric-skeleton" key={i} />
        ))}
      </div>
      <div className="skeleton content-skeleton" />
      <span className="sr-only">Memuat data…</span>
    </div>
  );
}

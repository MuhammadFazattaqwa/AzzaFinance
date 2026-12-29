import Link from "next/link";
import { Search, ChevronLeft, ChevronRight, Inbox } from "lucide-react";
export type TableRow = {
  id: string;
  cells: React.ReactNode[];
  search?: string;
};
export function DataTable({
  title,
  columns,
  rows,
  query = {},
  path,
  empty = "Belum ada catatan. Mulai dengan menambahkan data pertama.",
  searchable = true,
}: {
  title: string;
  columns: string[];
  rows: TableRow[];
  query?: Record<string, string | undefined>;
  path: string;
  empty?: string;
  searchable?: boolean;
}) {
  const filtered = query.q
    ? rows.filter((r) =>
        (r.search ?? r.id)
          .toLocaleLowerCase("id")
          .includes(query.q!.toLocaleLowerCase("id")),
      )
    : rows;
  const pages = Math.max(1, Math.ceil(filtered.length / 20)),
    page = Math.min(pages, Math.max(1, Number(query.page) || 1)),
    slice = filtered.slice((page - 1) * 20, page * 20);
  const pageHref = (n: number) => {
    const params = new URLSearchParams(
      Object.entries({ ...query, page: String(n) }).filter(
        (e): e is [string, string] => Boolean(e[1]),
      ),
    );
    return `${path}?${params}`;
  };
  return (
    <section className="panel table-panel">
      <div className="panel-header">
        <div>
          <h2>{title}</h2>
          <span className="subtle">{filtered.length} catatan</span>
        </div>
        {searchable && (
          <form className="table-search" action={path}>
            {Object.entries(query)
              .filter(([k, v]) => k !== "q" && k !== "page" && v)
              .map(([k, v]) => (
                <input key={k} type="hidden" name={k} value={v} />
              ))}
            <Search size={16} />
            <input
              aria-label={`Cari ${title.toLowerCase()}`}
              type="search"
              name="q"
              defaultValue={query.q}
              placeholder="Cari catatan…"
            />
            <button type="submit">Cari</button>
          </form>
        )}
      </div>
      {slice.length ? (
        <>
          <div
            className="table-scroll"
            role="region"
            aria-label={title}
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slice.map((row) => (
                  <tr key={row.id}>
                    {row.cells.map((cell, i) => (
                      <td key={i}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-footer">
            <span>
              {(page - 1) * 20 + 1}–{Math.min(page * 20, filtered.length)} dari{" "}
              {filtered.length} catatan
            </span>
            <div>
              {page > 1 ? (
                <Link
                  href={pageHref(page - 1)}
                  className="pagination-button"
                  aria-label="Halaman sebelumnya"
                >
                  <ChevronLeft size={16} />
                </Link>
              ) : (
                <span className="pagination-button disabled">
                  <ChevronLeft size={16} />
                </span>
              )}
              <span className="page-number">{page}</span>
              {page < pages ? (
                <Link
                  href={pageHref(page + 1)}
                  className="pagination-button"
                  aria-label="Halaman berikutnya"
                >
                  <ChevronRight size={16} />
                </Link>
              ) : (
                <span className="pagination-button disabled">
                  <ChevronRight size={16} />
                </span>
              )}
            </div>
          </div>
        </>
      ) : (
        <div className="empty-state">
          <Inbox size={27} />
          <strong>
            {query.q ? "Tidak ada hasil untuk pencarian ini" : empty}
          </strong>
          {query.q && <Link href={path}>Hapus pencarian</Link>}
        </div>
      )}
    </section>
  );
}

import Link from "next/link";
import { Search, ChevronLeft, ChevronRight, Inbox } from "lucide-react";
export type TableRow = {
  id: string;
  cells: React.ReactNode[];
  search?: string;
  mobile?: React.ReactNode;
};
export type TableColumn =
  | string
  | {
      label: string;
      align?: "left" | "right" | "center";
      width?: string;
    };
export function DataTable({
  title,
  columns,
  rows,
  query = {},
  path,
  empty = "Belum ada catatan. Mulai dengan menambahkan data pertama.",
  searchable = true,
  compact = false,
}: {
  title: string;
  columns: TableColumn[];
  rows: TableRow[];
  query?: Record<string, string | undefined>;
  path: string;
  empty?: string;
  searchable?: boolean;
  compact?: boolean;
}) {
  const columnDetails = columns.map((column) =>
    typeof column === "string" ? { label: column } : column,
  );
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
  const mobileCards =
    slice.length > 0 && slice.every((row) => row.mobile !== undefined);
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
            className={`table-scroll${mobileCards ? " table-has-mobile-cards" : ""}`}
            role="region"
            aria-label={title}
            tabIndex={0}
          >
            <table className={compact ? "data-table-compact" : undefined}>
              <colgroup>
                {columnDetails.map((column) => (
                  <col
                    key={column.label}
                    style={column.width ? { width: column.width } : undefined}
                  />
                ))}
              </colgroup>
              <thead>
                <tr>
                  {columnDetails.map((column) => (
                    <th
                      key={column.label}
                      scope="col"
                      data-align={column.align}
                    >
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slice.map((row) => (
                  <tr key={row.id}>
                    {row.cells.map((cell, i) => (
                      <td key={i} data-align={columnDetails[i]?.align}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {mobileCards && (
            <div
              className="table-mobile-list"
              role="list"
              aria-label={`${title} — tampilan HP`}
            >
              {slice.map((row) => (
                <div className="table-mobile-row" role="listitem" key={row.id}>
                  {row.mobile}
                </div>
              ))}
            </div>
          )}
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

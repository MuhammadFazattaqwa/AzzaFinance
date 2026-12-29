"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  Factory,
  Truck,
  ClipboardCheck,
  ClipboardList,
  Store,
  Package,
  Boxes,
  ArrowLeftRight,
  Landmark,
  Wallet,
  CalendarClock,
  ChartNoAxesCombined,
  Settings2,
  ChevronRight,
  Menu,
  X,
  LogOut,
  Sprout,
  CircleHelp,
  ChevronDown,
  Plus,
} from "lucide-react";
import type { Role } from "@/lib/domain/types";
const groups = [
  {
    name: "RINGKASAN",
    items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    name: "OPERASIONAL",
    items: [
      { href: "/production", label: "Produksi", icon: Factory },
      { href: "/distribution", label: "Distribusi", icon: Truck },
      { href: "/settlements", label: "Setoran & retur", icon: ClipboardCheck },
      { href: "/daily-book", label: "Buku toko harian", icon: ClipboardList },
      { href: "/outlets", label: "Lapak & toko", icon: Store },
      { href: "/products", label: "Produk", icon: Package },
      { href: "/materials", label: "Bahan baku", icon: Boxes },
      { href: "/sales", label: "Penjualan langsung", icon: Plus },
    ],
  },
  {
    name: "KEUANGAN",
    items: [
      {
        href: "/finance/transactions",
        label: "Transaksi",
        icon: ArrowLeftRight,
      },
      { href: "/finance/savings", label: "Tabungan", icon: Wallet },
      {
        href: "/finance/recurring",
        label: "Tanggungan rutin",
        icon: CalendarClock,
      },
      { href: "/finance/debts", label: "Utang", icon: Landmark },
      { href: "/reports", label: "Laporan", icon: ChartNoAxesCombined },
    ],
  },
  {
    name: "PREFERENSI",
    items: [{ href: "/settings", label: "Pengaturan", icon: Settings2 }],
  },
];
export function AppShell({
  children,
  businessName,
  role,
  pending,
}: {
  children: React.ReactNode;
  businessName: string;
  role: Role;
  pending: number;
}) {
  const router = useRouter();
  const path = usePathname(),
    [open, setOpen] = useState(false);
  const active = (href: string) =>
    href === "/" ? path === "/" : path.startsWith(href);
  async function logout() {
    const r = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    if (r.ok) {
      router.replace("/login");
      router.refresh();
    }
  }
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Langsung ke konten
      </a>
      <header className="mobile-header">
        <Link href="/" className="brand">
          <span className="brandmark">A</span>
          <strong>Azza Finance</strong>
        </Link>
        <div className="mobile-header-actions">
          <Link
            href="/guide"
            className="icon-button"
            aria-label="Panduan penggunaan"
            title="Panduan penggunaan"
            onClick={() => setOpen(false)}
          >
            <CircleHelp size={21} />
          </Link>
          <button
            className="icon-button"
            aria-label="Buka navigasi"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Menu size={21} />
          </button>
        </div>
      </header>
      {open && (
        <button
          className="nav-overlay"
          aria-label="Tutup navigasi"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={`sidebar ${open ? "is-open" : ""}`}>
        <div className="brand-row">
          <Link href="/" className="brand" onClick={() => setOpen(false)}>
            <span className="brandmark">A</span>
            <span>
              <strong>
                Azza Finance<span className="brand-period">.</span>
              </strong>
              <small>KEUANGAN & OPERASIONAL</small>
            </span>
          </Link>
          <button
            className="icon-button close-nav"
            aria-label="Tutup navigasi"
            onClick={() => setOpen(false)}
          >
            <X size={18} />
          </button>
        </div>
        <Link
          className="business-switch"
          href="/settings"
          onClick={() => setOpen(false)}
        >
          <span className="business-icon">
            <Sprout size={18} />
          </span>
          <span>
            <strong>{businessName}</strong>
            <small>Ruang kerja usaha</small>
          </span>
          <ChevronDown size={15} />
        </Link>
        <nav aria-label="Navigasi utama">
          {groups.map((group) => (
            <div className="nav-group" key={group.name}>
              <p>{group.name}</p>
              {group.items
                .filter(
                  (i) =>
                    role === "owner" ||
                    ![
                      "/finance/debts",
                      "/finance/savings",
                      "/finance/recurring",
                      "/settings",
                    ].includes(i.href),
                )
                .map(({ href, label, icon: Icon }) => (
                  <Link
                    href={href}
                    key={href}
                    className={`nav-link ${active(href) ? "active" : ""}`}
                    aria-current={active(href) ? "page" : undefined}
                    title={label}
                    onClick={() => setOpen(false)}
                  >
                    <Icon size={18} strokeWidth={1.8} />
                    <span>{label}</span>
                    {href === "/settlements" && pending > 0 && (
                      <b className="nav-count">{pending}</b>
                    )}
                  </Link>
                ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Link
            className="help-link"
            href="/guide"
            title="Panduan penggunaan"
            aria-current={path === "/guide" ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            <CircleHelp size={17} />
            <span>Panduan penggunaan</span>
            <ChevronRight size={14} />
          </Link>
          <div className="profile">
            <span className="avatar">{role === "owner" ? "PU" : "OP"}</span>
            <span>
              <strong>{role === "owner" ? "Pemilik usaha" : "Operator"}</strong>
              <small>Sesi terverifikasi</small>
            </span>
            <button
              onClick={logout}
              className="icon-button"
              aria-label="Keluar"
              title="Keluar"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main-column">
        <div className="workspace-bar">
          <div>
            <span className="workspace-dot" />
            {businessName}
            <ChevronRight size={13} />
            <span>Ruang kerja</span>
          </div>
          <span className="environment">DATA USAHA</span>
        </div>
        <main id="main" className="page-content">
          {children}
        </main>
        <footer className="app-footer">
          <span>
            Azza Finance <span>·</span> Catatan usaha yang terhubung.
          </span>
          <span>Rupiah · WIB (Asia/Jakarta)</span>
        </footer>
      </div>
      <nav className="bottom-nav" aria-label="Navigasi mobile">
        {[
          { href: "/", label: "Dashboard", icon: LayoutDashboard },
          { href: "/production", label: "Operasional", icon: Factory },
          { href: "/settlements", label: "Setoran", icon: ClipboardCheck },
          { href: "/finance/transactions", label: "Keuangan", icon: Wallet },
        ].map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={
              (
                href === "/finance/transactions"
                  ? path.startsWith("/finance/")
                  : href === "/settlements"
                    ? path.startsWith("/settlements") ||
                      path.startsWith("/daily-book")
                    : active(href)
              )
                ? "active"
                : ""
            }
          >
            <Icon size={20} />
            <span>{label}</span>
          </Link>
        ))}
        <button onClick={() => setOpen(true)}>
          <Menu size={20} />
          <span>Lainnya</span>
        </button>
      </nav>
    </div>
  );
}

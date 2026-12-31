"use client";
import { useState } from "react";
import Link from "next/link";
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { rupiah } from "@/lib/formatting";
type Point = {
  date: string;
  omzet: number;
  laba: number | null;
  masuk: number;
  keluar: number;
};
export function FinanceChart({
  data,
  revenue,
  profit,
  provisional,
  profitKnown = true,
  businessDays = false,
  reportHref,
}: {
  data: Point[];
  revenue: number;
  profit: number;
  provisional: boolean;
  profitKnown?: boolean;
  businessDays?: boolean;
  reportHref?: string;
}) {
  const [tab, setTab] = useState("sales");
  return (
    <section className="panel chart-panel">
      <div className="panel-header">
        <div>
          <h2>
            {tab === "sales"
              ? businessDays
                ? "Omzet & laba harian"
                : profitKnown
                  ? "Omzet & laba"
                  : "Omzet penjualan"
              : "Arus kas"}
          </h2>
          <span className="subtle">
            {tab === "sales"
              ? businessDays
                ? "Kiriman hari ini − belanja bahan kemarin − biaya operasional hari ini"
                : "Berdasarkan tanggal penjualan"
              : "Berdasarkan tanggal uang diterima / dibayar"}
          </span>
        </div>
        <div className="segmented">
          <button
            aria-pressed={tab === "sales"}
            onClick={() => setTab("sales")}
          >
            Penjualan
          </button>
          <button aria-pressed={tab === "cash"} onClick={() => setTab("cash")}>
            Arus kas
          </button>
        </div>
      </div>
      <div className="chart-summary">
        <div>
          <small>
            {tab === "sales" ? "Omzet terverifikasi" : "Uang masuk eksternal"}
          </small>
          <strong>
            {rupiah(
              tab === "sales" ? revenue : data.reduce((n, p) => n + p.masuk, 0),
            )}
          </strong>
        </div>
        {(tab !== "sales" || profitKnown || businessDays) && (
          <div>
            <small>
              {tab === "sales"
                ? `Laba ${provisional ? "sementara" : "harian"}`
                : "Uang keluar eksternal"}
            </small>
            <strong>
              {tab === "sales" && !profitKnown
                ? "Belum lengkap"
                : rupiah(
                    tab === "sales"
                      ? profit
                      : data.reduce((n, p) => n + p.keluar, 0),
                  )}
            </strong>
          </div>
        )}
      </div>
      {data.length ? (
        <div
          className="chart-wrap"
          role="img"
          aria-label="Grafik harian; rincian angka tersedia pada laporan"
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <ComposedChart
              data={data}
              margin={{ top: 12, right: 8, bottom: 0, left: 0 }}
            >
              <CartesianGrid
                vertical={false}
                stroke="var(--chart-grid)"
                strokeDasharray="3 4"
              />
              <XAxis
                dataKey="date"
                tickFormatter={(d) =>
                  `${String(d).slice(8)}/${String(d).slice(5, 7)}`
                }
                tickLine={false}
                axisLine={false}
                fontSize={11}
                tickMargin={12}
              />
              <YAxis
                tickFormatter={(n) =>
                  `${n < 0 ? "−" : ""}${Math.abs(n) >= 1000000 ? `${Math.abs(n) / 1000000} jt` : `${Math.abs(n) / 1000} rb`}`
                }
                tickLine={false}
                axisLine={false}
                width={57}
                fontSize={11}
              />
              <Tooltip
                itemStyle={{ color: "var(--text-body)" }}
                formatter={(v) => rupiah(Number(v))}
                labelFormatter={(v) => `Tanggal ${v}`}
                contentStyle={{
                  borderRadius: 10,
                  border: "1px solid var(--border)",
                  fontSize: 12,
                }}
              />
              <Bar
                isAnimationActive={false}
                dataKey={tab === "sales" ? "omzet" : "masuk"}
                name={tab === "sales" ? "Omzet" : "Kas masuk"}
                fill="var(--brand)"
                radius={[5, 5, 0, 0]}
                maxBarSize={34}
              />
              {tab === "sales" ? (
                profitKnown || businessDays ? (
                  <Line
                    isAnimationActive={false}
                    dataKey="laba"
                    name={businessDays ? "Laba harian" : "Laba internal"}
                    type="linear"
                    stroke="var(--chart-secondary)"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: "var(--chart-secondary)" }}
                  />
                ) : null
              ) : (
                <Bar
                  isAnimationActive={false}
                  dataKey="keluar"
                  name="Kas keluar"
                  fill="var(--chart-outflow)"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={34}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="empty-state chart-empty">
          Belum ada data untuk periode ini.
        </div>
      )}
      <div className="chart-footer">
        <span>
          <i className="legend lime" />
          {tab === "sales" ? "Omzet aktual" : "Kas masuk"}
        </span>
        {(tab !== "sales" || profitKnown || businessDays) && (
          <span>
            <i className={`legend ${tab === "sales" ? "blue" : "slate"}`} />
            {tab === "sales"
              ? businessDays
                ? "Laba harian"
                : "Laba internal"
              : "Kas keluar"}
          </span>
        )}
        <Link
          href={
            reportHref ?? (businessDays ? "/reports?view=daily" : "/reports")
          }
        >
          Lihat laporan →
        </Link>
      </div>
    </section>
  );
}

import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@/styles/globals.css";
export const metadata: Metadata = {
  title: {
    default: "Azza Finance — Keuangan & Operasional",
    template: "%s | Azza Finance",
  },
  description:
    "Manajemen produksi, distribusi konsinyasi, setoran, kas, tabungan dan utang Azza Snack.",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}

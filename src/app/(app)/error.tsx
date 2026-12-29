"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="empty-state">
      <h1>Data belum dapat dimuat</h1>
      <p>
        Periksa koneksi dan konfigurasi penyimpanan. Data yang belum
        dikonfirmasi server tidak dianggap tersimpan.
      </p>
      <Button onClick={reset}>Coba lagi</Button>
    </div>
  );
}

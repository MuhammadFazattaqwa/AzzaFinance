import Link from "next/link";
export default function NotFound() {
  return (
    <div className="empty-state">
      <h1>Catatan tidak ditemukan</h1>
      <p>Data mungkin tidak tersedia atau berada di luar akses usaha Anda.</p>
      <Link className="button button-secondary" href="/">
        Kembali ke dashboard
      </Link>
    </div>
  );
}

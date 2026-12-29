"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LockKeyhole, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
export function LoginForm({
  configured,
  reset = false,
}: {
  configured: boolean;
  reset?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [recover, setRecover] = useState(false);
  async function submit(action: string, data: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...data }),
      });
      const result = await r.json();
      if (!r.ok) {
        setError(result.error);
        return;
      }
      if (action === "recover") setMessage(result.message);
      else {
        router.replace("/");
        router.refresh();
      }
    } catch {
      setError("Gagal menghubungi server. Periksa koneksi dan coba lagi.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className="alert alert-info" role="status">
          {message}
        </div>
      )}
      {configured ? (
        <form
          className="login-form"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            submit(reset ? "reset" : recover ? "recover" : "login", {
              email: f.get("email"),
              password: f.get("password"),
            });
          }}
        >
          {!reset && (
            <label className="form-field">
              <span>Alamat email</span>
              <input type="email" name="email" autoComplete="email" required />
            </label>
          )}
          {!recover && (
            <label className="form-field">
              <span>
                {reset ? "Kata sandi baru (minimal 12 karakter)" : "Kata sandi"}
              </span>
              <input
                type="password"
                name="password"
                minLength={reset ? 12 : 1}
                required
                autoComplete={reset ? "new-password" : "current-password"}
              />
            </label>
          )}
          <Button className="login-submit" disabled={busy} type="submit">
            {busy ? (
              <LoaderCircle className="spin" size={17} />
            ) : reset ? (
              "Simpan kata sandi"
            ) : recover ? (
              "Kirim tautan pemulihan"
            ) : (
              "Masuk ke ruang kerja"
            )}
            <ArrowRight size={17} />
          </Button>
          {!reset && (
            <button
              className="text-link recover-link"
              type="button"
              onClick={() => setRecover(!recover)}
            >
              {recover ? "Kembali ke halaman masuk" : "Lupa kata sandi?"}
            </button>
          )}
        </form>
      ) : (
        <div className="login-info">
          <strong>Supabase belum dikonfigurasi</strong>
          <p>
            Isi konfigurasi proyek AzzaFinance di .env.local dan jalankan
            migrasi sesuai panduan setup.
          </p>
          <Link className="text-link" href="/login">
            Periksa konfigurasi kembali →
          </Link>
        </div>
      )}
      <p className="login-security">
        <LockKeyhole size={13} /> Akses terbatas sesuai peran dan usaha.
      </p>
    </>
  );
}

import { redirect } from "next/navigation";
import { getActor } from "@/lib/server/context";
import { configured } from "@/lib/supabase/server";
import { LoginForm } from "@/components/forms/login-form";
export const dynamic = "force-dynamic";
export default async function Login() {
  if (await getActor()) redirect("/");
  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="brand auth-brand">
          <span className="brandmark">A</span>
          <strong>
            Azza Finance<span className="brand-period">.</span>
          </strong>
        </div>
        <h1>Selamat datang kembali.</h1>
        <p className="auth-description">
          Satu tempat untuk produksi, distribusi,
          <br />
          dan keuangan Azza Snack.
        </p>
        <LoginForm configured={configured()} />
      </div>
      <span className="auth-footer">Azza Snack · Keuangan & operasional</span>
    </main>
  );
}

import { LoginForm } from "@/components/forms/login-form";
import { configured } from "@/lib/supabase/server";
export const dynamic = "force-dynamic";
export default function ResetPassword() {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1>Pulihkan akses</h1>
        <p className="auth-description">
          Gunakan tautan pemulihan yang dikirim ke email Anda.
        </p>
        <LoginForm configured={configured()} reset />
      </section>
    </main>
  );
}

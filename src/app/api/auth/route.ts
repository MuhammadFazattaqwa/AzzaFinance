import { NextResponse } from "next/server";
import { z } from "zod";
import { configured, supabaseAuth } from "@/lib/supabase/server";
import { sameOrigin } from "@/lib/server/context";

export async function POST(request: Request) {
  try {
    await sameOrigin();
    const form = await request.json();
    const action = z
      .enum(["login", "logout", "recover", "reset"])
      .parse(form.action);
    if (!configured())
      return NextResponse.json(
        { error: "Supabase belum dikonfigurasi." },
        { status: 503 },
      );
    const auth = await supabaseAuth();
    if (action === "logout") {
      const { error } = await auth.auth.signOut();
      if (error) throw error;
    } else if (action === "reset") {
      const {
        data: { user },
        error: userError,
      } = await auth.auth.getUser();
      if (userError || !user)
        return NextResponse.json(
          { error: "Tautan pemulihan tidak valid atau kedaluwarsa." },
          { status: 401 },
        );
      const { error } = await auth.auth.updateUser({
        password: z.string().min(12).max(200).parse(form.password),
      });
      if (error) throw error;
    } else {
      const email = z.email().parse(form.email);
      if (action === "recover") {
        const { error } = await auth.auth.resetPasswordForEmail(email, {
          redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`,
        });
        if (error) throw error;
        return NextResponse.json({
          ok: true,
          message: "Jika alamat terdaftar, tautan pemulihan akan dikirim.",
        });
      }
      const { error } = await auth.auth.signInWithPassword({
        email,
        password: z.string().min(1).max(200).parse(form.password),
      });
      if (error)
        return NextResponse.json(
          { error: "Email atau kata sandi tidak sesuai." },
          { status: 401 },
        );
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Permintaan tidak dapat diproses. Periksa data dan koneksi." },
      { status: 422 },
    );
  }
}

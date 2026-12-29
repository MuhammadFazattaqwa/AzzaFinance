import { NextResponse } from "next/server";
import { supabaseAuth, configured } from "@/lib/supabase/server";
export async function GET(request: Request) {
  const url = new URL(request.url),
    code = url.searchParams.get("code");
  if (configured() && code) {
    const { error } = await (
      await supabaseAuth()
    ).auth.exchangeCodeForSession(code);
    if (!error)
      return NextResponse.redirect(
        new URL(
          url.searchParams.get("next") === "/reset-password"
            ? "/reset-password"
            : "/",
          url.origin,
        ),
      );
  }
  return NextResponse.redirect(new URL("/login?error=pemulihan", url.origin));
}

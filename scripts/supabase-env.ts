import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* Deployment may supply environment variables. */
}

export function serverDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
    throw new Error(
      "Lengkapi NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, dan SUPABASE_SECRET_KEY di .env.local.",
    );
  if (!z.url().safeParse(url).success)
    throw new Error("NEXT_PUBLIC_SUPABASE_URL bukan URL yang valid.");
  if (!z.url().safeParse(process.env.NEXT_PUBLIC_APP_URL).success)
    throw new Error("Isi NEXT_PUBLIC_APP_URL dengan URL aplikasi yang valid.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function ownerId(argument?: string) {
  const value = argument || process.env.SUPABASE_OWNER_USER_ID;
  if (!z.uuid().safeParse(value).success)
    throw new Error(
      "Isi SUPABASE_OWNER_USER_ID dengan UUID dari Authentication > Users.",
    );
  return value!;
}

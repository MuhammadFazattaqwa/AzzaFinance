import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const directory = "supabase/migrations";
const files = readdirSync(directory)
  .filter((f) => f.endsWith(".sql"))
  .sort();
const statements = files.map(
  (name) =>
    `-- ${name}\n${readFileSync(`${directory}/${name}`, "utf8")
      .replace(/^begin;\s*$/gim, "")
      .replace(/^commit;\s*$/gim, "")}`,
);
writeFileSync(
  "supabase/setup.sql",
  `-- HANYA untuk proyek AzzaFinance yang masih kosong. Jalankan sekali melalui SQL Editor.\n-- Untuk proyek yang sudah memiliki tabel gunakan Supabase CLI dan riwayat migrasinya.\nbegin;\n${statements.join("\n\n")}\ncommit;\n`,
);
console.log(
  `supabase/setup.sql siap: ${files.length} migrasi, satu transaksi, tanpa data contoh.`,
);

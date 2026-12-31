import { beforeEach, describe, it, expect, vi } from "vitest";
import type { State } from "@/lib/domain/types";
vi.mock("@/lib/server/context", () => ({
  getActor: vi.fn(),
  readState: vi.fn(),
  publicState: (s: State) => s,
}));
import { getActor, readState } from "@/lib/server/context";
import { GET } from "@/app/api/reports/route";
import { reportFixture } from "./helpers/reporting";
import { businessDayFixture } from "./helpers/business-day";
beforeEach(() => vi.clearAllMocks());
describe("ekspor laporan dari API", () => {
  it("laporan harian menghubungkan pembayaran terlambat ke tanggal kiriman dan menjaga ekspor tanggal kas", async () => {
    const f = businessDayFixture();
    f.buy();
    f.reconcile(f.ship());
    f.receive(220000);
    vi.mocked(getActor).mockResolvedValue(f.actor);
    vi.mocked(readState).mockResolvedValue(f.state);
    const response = await GET(
      new Request(
        `https://azza.test/api/reports?view=daily&section=receipts&from=${f.day}&to=${f.day}&q=tri`,
      ),
    );
    expect(response.status).toBe(200);
    const csv = await response.text();
    expect(csv).toContain(`"${f.day}","${f.late}","MBAK TRI","220000"`);
    const actual = await GET(
      new Request(
        `https://azza.test/api/reports?view=daily&section=cash&from=${f.late}&to=${f.late}`,
      ),
    );
    expect(await actual.text()).toContain(
      `"${f.late}","0","0","0","220000","0"`,
    );
  });
  it("pemilik memakai laporan harian baru secara default dan operator tidak dapat membuka ekspornya", async () => {
    const f = businessDayFixture();
    f.buy();
    f.reconcile(f.ship());
    vi.mocked(getActor).mockResolvedValue(f.actor);
    vi.mocked(readState).mockResolvedValue(f.state);
    const url = `https://azza.test/api/reports?from=${f.day}&to=${f.day}`;
    const response = await GET(new Request(url));
    expect(await response.text()).toContain('"laba_harian_rp"');
    const legacy = await GET(new Request(`${url}&view=profit`));
    expect(await legacy.text()).toContain('"laba_harian_rp"');
    vi.clearAllMocks();
    vi.mocked(getActor).mockResolvedValue({ ...f.actor, role: "operator" });
    expect((await GET(new Request(`${url}&view=daily`))).status).toBe(403);
    expect(readState).not.toHaveBeenCalled();
  });
  it("memerlukan autentikasi dan menolak operator sebelum membaca tanggungan", async () => {
    vi.mocked(getActor).mockResolvedValue(null);
    expect(
      (await GET(new Request("https://azza.test/api/reports?view=recurring")))
        .status,
    ).toBe(401);
    const f = reportFixture();
    vi.mocked(getActor).mockResolvedValue({ ...f.actor, role: "operator" });
    expect(
      (await GET(new Request("https://azza.test/api/reports?view=recurring")))
        .status,
    ).toBe(403);
    expect(readState).not.toHaveBeenCalled();
  });
  it("mengekspor pembayaran dengan tanggal bayar dan hasil pencarian yang sama", async () => {
    const f = reportFixture();
    f.pay("motor", 20000);
    f.pay("motor", 21000, f.middle);
    f.pay("belanja", 66000, f.middle, f.middle);
    vi.mocked(getActor).mockResolvedValue(f.actor);
    vi.mocked(readState).mockResolvedValue(f.state);
    const r = await GET(
      new Request(
        `https://azza.test/api/reports?view=recurring&from=${f.middle}&to=${f.middle}&q=motor&section=payments&outlet=ignored&product=ignored&account=ignored`,
      ),
    );
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toContain("text/csv");
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(r.headers.get("Content-Disposition")).toContain("-pembayaran-");
    const csv = await r.text();
    expect(csv.trim().split("\r\n")).toHaveLength(2);
    expect(csv).toContain(
      `"${f.middle}","CICILAN KREDIT MOTOR","${f.start}","21000"`,
    );
    expect(csv).not.toContain("66000");
    expect(csv).not.toContain("20000");
  });
  it("mengekspor status jadwal pada akhir periode dan tidak memakai pembayaran setelahnya", async () => {
    const f = reportFixture();
    f.pay("motor", 20000);
    f.pay("motor", 21000, f.middle);
    vi.mocked(getActor).mockResolvedValue(f.actor);
    vi.mocked(readState).mockResolvedValue(f.state);
    const r = await GET(
      new Request(
        `https://azza.test/api/reports?view=recurring&from=${f.start}&to=${f.start}&section=schedule&q=motor`,
      ),
    );
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Disposition")).toContain("-jadwal-");
    const csv = await r.text();
    expect(csv).toContain('"41000","20000","21000","Terbayar sebagian"');
    expect(csv).not.toContain('"41000","41000","0","Terbayar"');
  });
  it("penjualan memakai harga transaksi historis dan tidak meminta data biaya per produk", async () => {
    const f = reportFixture();
    f.sale();
    f.post({
      type: "product",
      id: f.productId,
      name: "Tahu Bakso",
      unit: "Biji",
      price: 3000,
    });
    vi.mocked(getActor).mockResolvedValue(f.actor);
    vi.mocked(readState).mockResolvedValue(f.state);
    const r = await GET(
      new Request(
        `https://azza.test/api/reports?view=sales&from=${f.start}&to=${f.end}`,
      ),
    );
    expect(r.status).toBe(200);
    const csv = await r.text();
    expect(csv).toContain('"harga_setoran_per_unit_rp"');
    expect(csv).toContain('"2200","22000"');
    expect(csv).not.toContain("hpp");
    expect(csv).not.toContain("status_biaya");
    expect(csv).not.toContain('"3000"');
  });
});

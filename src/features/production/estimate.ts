import { z } from "zod";
import { exact, round, sum } from "@/lib/domain/finance";

const money = z.number().int().min(0).max(1_000_000_000_000);
const quantity = z
  .string()
  .regex(/^(0|[1-9]\d*)(\.\d{1,3})?$/)
  .refine((v) => Number(v) <= 100_000_000, "Jumlah terlalu besar.");
export const estimateSchema = z.object({
  title: z.string().trim().min(1).max(120),
  products: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        qty: z.number().int().min(0).max(100_000_000),
        price: money,
      }),
    )
    .min(1)
    .max(30),
  materials: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        qty: quantity.refine(
          (v) => Number(v) > 0,
          "Jumlah pembelian harus lebih dari nol.",
        ),
        price: money,
        usedQty: quantity,
      }),
    )
    .min(1)
    .max(50)
    .refine(
      (lines) => lines.every((l) => exact(l.usedQty).lte(l.qty)),
      "Pemakaian bahan tidak boleh melebihi jumlah pembelian.",
    ),
  additionalCost: money,
  cycles: z.number().int().min(1).max(366),
  assumeAllSold: z.boolean(),
});
export type ProductionEstimate = z.infer<typeof estimateSchema>;
function safeMoney(value: Parameters<typeof exact>[0]) {
  if (exact(value).abs().gt(Number.MAX_SAFE_INTEGER))
    throw new Error("Nominal simulasi melebihi batas Rupiah yang aman.");
  return round(value);
}
export function calculateEstimate(input: unknown) {
  const data = estimateSchema.parse(input);
  const products = data.products.map((l) => ({
    ...l,
    total: safeMoney(exact(l.qty).mul(l.price)),
  }));
  const materials = data.materials.map((l) => {
    const purchase = safeMoney(exact(l.qty).mul(l.price)),
      consumed = exact(l.usedQty).eq(l.qty)
        ? purchase
        : safeMoney(exact(l.usedQty).mul(l.price));
    return { ...l, purchase, consumed, remaining: purchase - consumed };
  });
  const potential = safeMoney(sum(products.map((l) => l.total))),
    purchases = safeMoney(sum(materials.map((l) => l.purchase))),
    consumed = safeMoney(sum(materials.map((l) => l.consumed))),
    cost = safeMoney(exact(consumed).plus(data.additionalCost));
  const surplus = data.assumeAllSold ? potential - cost : null;
  return {
    data,
    products,
    materials,
    potential,
    purchases,
    consumed,
    remaining: sum(materials.map((l) => l.remaining)),
    cost,
    surplus,
    projected:
      surplus === null ? null : safeMoney(exact(surplus).mul(data.cycles)),
  };
}
export function photoExample(): ProductionEstimate {
  return {
    title: "Contoh produksi dari foto",
    products: [
      { name: "Tahu Bakso", qty: 300, price: 2200 },
      { name: "Tahu Topping", qty: 14, price: 11000 },
      { name: "Tahu Cabai", qty: 80, price: 4500 },
      { name: "Tahu Topping Biji", qty: 80, price: 1800 },
    ],
    materials: [
      { name: "Tahu Putih", qty: "150", price: 1250, usedQty: "150" },
      { name: "Tahu Pong", qty: "12", price: 10000, usedQty: "12" },
      { name: "Plastik + saus", qty: "1", price: 100000, usedQty: "1" },
      { name: "Minyak", qty: "2", price: 20000, usedQty: "2" },
      { name: "LPG", qty: "2", price: 20000, usedQty: "2" },
      { name: "Gilingan", qty: "1", price: 340000, usedQty: "1" },
      { name: "FC dll.", qty: "1", price: 10000, usedQty: "1" },
      { name: "T. Ayam", qty: "1", price: 20000, usedQty: "1" },
      { name: "Cabai", qty: "1", price: 20000, usedQty: "1" },
    ],
    additionalCost: 0,
    cycles: 30,
    assumeAllSold: true,
  };
}

export function initialSavedEstimate(
  saved: { id: string; payload: Record<string, unknown> }[],
) {
  for (const item of [...saved].reverse()) {
    const parsed = estimateSchema.safeParse(item.payload);
    if (parsed.success) return { id: item.id, data: parsed.data };
  }
  return { id: undefined, data: photoExample() };
}

import { randomUUID } from "node:crypto";
import type { State } from "./types";
import { saleDue } from "./finance";
export function offsetFree(s: State, id: string) {
  const offset = s.offsets.find((o) => o.id === id);
  return offset
    ? offset.amount -
        s.offsetAllocations
          .filter((a) => a.offsetId === id)
          .reduce((n, a) => n + a.amount, 0)
    : 0;
}
export function allocateOffsets(s: State, outletId: string) {
  for (const offset of s.offsets.filter((o) => o.outletId === outletId))
    for (const sale of s.sales.filter((sale) => sale.outletId === outletId)) {
      const amount = Math.min(offsetFree(s, offset.id), saleDue(s, sale.id));
      if (amount > 0)
        s.offsetAllocations.push({
          id: randomUUID(),
          offsetId: offset.id,
          saleId: sale.id,
          amount,
        });
    }
}

import type { CashEntry, State } from "./types";

// Classification corrections are append-only audit records. Amounts and cash
// movement dates remain on the original immutable ledger entries.
export function cashCategory(s: State, entry: CashEntry) {
  const id = entry.reversalOf ?? entry.id;
  let category = entry.category;
  for (const operation of s.operations) {
    if (operation.cashCategoryChange?.ledgerId === id)
      category = operation.cashCategoryChange.toCategory;
  }
  return category;
}

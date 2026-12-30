const normalize = (unit: string) =>
  unit.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");

// Label corrections keep one selling unit equal to one; package conversion is a new product.
export function canCorrectProductUnit(previous: string, next: string) {
  const from = normalize(previous),
    to = normalize(next);
  if (from === to) return true;
  if (from === "1" && /\p{L}/u.test(to)) return true;
  const pieces = new Set(["biji", "buah", "pcs", "pc", "piece", "pieces"]);
  return pieces.has(from) && pieces.has(to);
}

export function completeReport(
  outstanding: number,
  returned: number,
  damaged = 0,
) {
  if (
    ![outstanding, returned, damaged].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    returned + damaged > outstanding
  )
    throw new Error(
      "Jumlah retur dan rusak melebihi barang yang belum selesai.",
    );
  return {
    sold: outstanding - returned - damaged,
    returned,
    damaged,
    remaining: 0,
  };
}

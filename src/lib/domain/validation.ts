import { z } from "zod";
z.config(z.locales.id());
const money = z
  .number()
  .int("Nominal harus Rupiah bulat.")
  .min(0)
  .max(1_000_000_000_000);
const positive = money.min(1);
const quantity = z.number().int().min(0).max(100_000_000);
const qty = z
  .string()
  .regex(/^(0|[1-9]\d*)(\.\d{1,3})?$/, "Kuantitas maksimal tiga desimal.")
  .refine(
    (v) => Number(v) > 0 && Number(v) <= 100_000_000,
    "Kuantitas harus lebih dari nol.",
  );
const countQty = z
  .string()
  .regex(/^(0|[1-9]\d*)(\.\d{1,3})?$/)
  .refine((value) => Number(value) <= 100_000_000, "Jumlah terlalu besar.");
const id = z.string().uuid("Referensi tidak valid.");
const name = z.string().trim().min(1, "Wajib diisi.").max(120);
const note = z.string().trim().max(2000).default("");
const date = z.iso.date("Tanggal tidak valid.");
const factor = z.number().int().min(0).max(100).nullable();
const base = { key: id, date, draftId: id.optional() };
const deduction = z.object({ ruleId: id, chargeDate: date, amount: positive });
const stockSelection = {
  lines: z
    .array(z.object({ lotId: id, qty: quantity.min(1), price: money }))
    .max(200)
    .default([]),
  productLines: z
    .array(
      z.object({
        productId: id,
        qty: quantity.min(1),
        price: money,
        expectedReady: z
          .number()
          .int()
          .min(0)
          .max(Number.MAX_SAFE_INTEGER)
          .optional(),
      }),
    )
    .min(1)
    .max(50)
    .optional(),
};
const debtFields = {
  creditor: name,
  principal: money,
  interest: money,
  fees: money,
  dueDate: z.union([date, z.literal("")]),
  minimum: money,
  operatingImpact: factor,
  risk: factor,
  interestFactor: factor,
  commitment: factor,
  criticalReason: note,
  allowExtra: z.boolean(),
  terms: note,
};
export const commandSchema = z.discriminatedUnion("type", [
  z.object({
    ...base,
    type: z.literal("deliveryCorrection"),
    deliveryId: id,
    expectedStamp: z.string().min(1).max(30000),
    reason: name,
    note,
    ...stockSelection,
  }),
  z.object({
    ...base,
    type: z.literal("order"),
    id: id.optional(),
    dueDate: date,
    kind: z.enum(["outlet", "direct"]),
    outletId: z.union([id, z.literal("")]),
    customer: note,
    lines: z
      .array(z.object({ productId: id, qty: quantity.min(1), price: money }))
      .min(1)
      .max(50),
    note,
  }),
  z.object({
    ...base,
    type: z.literal("orderCancel"),
    orderId: id,
    reason: name,
  }),
  z.object({
    ...base,
    type: z.literal("holiday"),
    id: id.optional(),
    from: date,
    to: date,
    reason: name,
    skippedRuleIds: z.array(id).max(100),
  }),
  z.object({
    ...base,
    type: z.literal("holidayCancel"),
    holidayId: id,
    reason: name,
  }),
  z.object({ ...base, type: z.literal("recurringImport") }),
  z.object({ ...base, type: z.literal("recurringDebtSync") }),
  z.object({
    ...base,
    type: z.literal("debtBalanceSet"),
    debtId: id,
    principal: money,
    interest: money,
    fees: money,
  }),
  z.object({
    ...base,
    type: z.literal("recurringOwnerSchedule"),
    fazaAnchor: z.union([date, z.literal("")]).default(""),
  }),
  z.object({
    ...base,
    type: z.literal("recurringRule"),
    id: id.optional(),
    name,
    debtId: id.optional(),
    frequency: z.enum([
      "daily",
      "weekly",
      "fortnightly",
      "monthly",
      "interval",
    ]),
    amount: positive,
    method: z.enum(["cash", "outlet_offset"]),
    outletId: z.union([id, z.literal("")]),
    ongoing: z.boolean(),
    attendanceRequired: z.boolean(),
    effectiveFrom: date,
    anchorDate: z.union([date, z.literal("")]),
    weekday: z.number().int().min(0).max(6).optional(),
    monthDay: z.number().int().min(1).max(31).optional(),
    monthEnd: z.boolean().optional(),
    intervalDays: z.number().int().min(1).max(366).optional(),
    note,
  }),
  z.object({
    ...base,
    type: z.literal("recurringSettle"),
    ruleId: id,
    reason: name,
  }),
  z.object({
    ...base,
    type: z.literal("attendance"),
    ruleId: id,
    status: z.enum(["present", "absent"]),
    note,
  }),
  z.object({
    ...base,
    type: z.literal("recurringPay"),
    ...deduction.shape,
    accountId: id.optional(),
    classification: z
      .enum(["unclassified", "expense", "withdrawal"])
      .optional(),
    confirmDate: z.boolean().default(false),
    note,
    fromReceiptId: id.optional(),
    expectedReceiptAmount: money.optional(),
    expectedReceiptFree: money.optional(),
    existingOffsetIds: z.array(id).max(50).optional(),
  }),
  z.object({
    ...base,
    type: z.literal("draft"),
    id: id.optional(),
    kind: z.enum([
      "purchase",
      "production",
      "delivery",
      "reconcile",
      "receipt",
      "cash",
      "transfer",
      "directSale",
      "debt",
      "debtPayment",
      "plan",
      "productionEstimate",
    ]),
    payload: z.record(z.string(), z.unknown()),
  }),
  z.object({
    ...base,
    type: z.literal("accountPolicy"),
    archived: z.boolean().optional(),
    accountId: id,
    protected: z.boolean(),
    reason: name,
  }),
  z.object({
    ...base,
    type: z.literal("product"),
    id: id.optional(),
    name,
    unit: name.refine(
      (value) => /\p{L}/u.test(value),
      "Isi nama satuan, misalnya Biji atau Paket, bukan angka.",
    ),
    price: money,
    active: z.boolean().default(true),
  }),
  z.object({
    ...base,
    type: z.literal("material"),
    id: id.optional(),
    name,
    unit: name,
    referencePrice: money.optional(),
  }),
  z.object({
    ...base,
    type: z.literal("templateMaterials"),
    items: z
      .array(z.object({ name, unit: name, referencePrice: money }))
      .min(1)
      .max(50),
  }),
  z.object({
    ...base,
    type: z.literal("outlet"),
    id: id.optional(),
    name,
    contact: note,
    schedule: note,
    active: z.boolean().default(true),
    prices: z.record(id, money).default({}),
  }),
  z.object({
    ...base,
    type: z.literal("account"),
    id: id.optional(),
    name,
    kind: z.enum(["cash", "bank", "savings"]),
    protected: z.boolean(),
    opening: money,
  }),
  z.object({
    ...base,
    type: z.literal("openingMaterial"),
    materialId: id,
    qty: z
      .string()
      .regex(/^(0|[1-9]\d*)(\.\d{1,3})?$/)
      .refine((value) => Number(value) <= 100_000_000, "Jumlah terlalu besar."),
    value: money,
    reason: name,
    correctSourceId: id.optional(),
    recoverMissingHistory: z.boolean().optional(),
    openingDate: date.optional(),
    expectedQty: z
      .string()
      .regex(/^(0|[1-9]\d*)(\.\d{1,3})?$/)
      .optional(),
    expectedValue: money.optional(),
  }),
  z.object({
    ...base,
    type: z.literal("openingStock"),
    productId: id,
    qty: quantity.min(1),
    value: money,
    estimated: z.boolean(),
    expiresOn: date,
    reason: name,
    correctLotId: id.optional(),
    recoverReturnLotId: id.optional(),
    returnRecoveryStamp: z.string().max(50000).optional(),
    expectedQty: quantity.optional(),
    expectedReady: quantity.optional(),
    expectedDisposed: quantity.optional(),
    expectedDisposedCost: money.optional(),
    expectedMovementId: id.optional(),
  }),
  z.object({
    ...base,
    type: z.literal("openingReceivable"),
    outletId: id,
    amount: positive,
    reason: name,
  }),
  z.object({
    ...base,
    type: z.literal("purchase"),
    dailyOnly: z.boolean().optional(),
    planId: id.optional(),
    supplier: z.string().trim().max(120).optional(),
    accountId: id.optional(),
    credit: z.boolean(),
    dueDate: z.union([date, z.literal("")]),
    lines: z
      .array(z.object({ materialId: id, qty, amount: positive }))
      .min(0)
      .max(50),
    materialCounts: z
      .array(
        z.object({
          materialId: id,
          remainingQty: countQty,
          expectedQty: countQty,
          expectedValue: money,
          expectedCountSource: id.optional(),
        }),
      )
      .min(1)
      .max(50)
      .optional(),
  }),
  z.object({
    ...base,
    type: z.literal("production"),
    targetStock: z.boolean().optional(),
    quantityOnly: z.boolean().optional(),
    planId: id.optional(),
    inputs: z
      .array(z.object({ materialId: id, qty }))
      .min(0)
      .max(50),
    outputs: z
      .array(
        z.object({
          productId: id,
          qty: quantity.min(1),
          cost: money.optional(),
          expiresOn: date,
          expectedReady: quantity.optional(),
        }),
      )
      .min(1)
      .max(30),
    directCost: money,
    accountId: id.optional(),
    estimated: z.boolean(),
    note,
  }),
  z.object({
    ...base,
    type: z.literal("delivery"),
    orderId: id.optional(),
    outletId: id,
    note,
    ...stockSelection,
  }),
  z.object({
    ...base,
    type: z.literal("reconcile"),
    reuseReturns: z.boolean().optional(),
    returnPolicy: z.literal("next_day").optional(),
    receiptBasis: z.enum(["gross", "net"]).optional(),
    deduction: deduction.optional(),
    deliveryId: id,
    salesDate: date,
    lines: z
      .array(
        z.object({
          lineId: id,
          sold: quantity,
          returned: quantity,
          damaged: quantity,
          remaining: quantity,
          saleable: z.boolean().optional(),
          returnedExpiresOn: date.optional(),
        }),
      )
      .min(1)
      .max(50),
    receipt: money,
    accountId: id.optional(),
    receiptDate: date,
    note,
  }),
  z.object({
    ...base,
    type: z.literal("receipt"),
    orderId: id.optional(),
    receiptBasis: z.enum(["gross", "net"]).optional(),
    autoAllocate: z.boolean().optional(),
    deduction: deduction.optional(),
    outletId: id,
    accountId: id,
    amount: positive,
    note,
  }),
  z.object({
    ...base,
    type: z.literal("allocate"),
    receiptId: id,
    saleId: id,
    amount: positive,
  }),
  z.object({
    ...base,
    type: z.literal("cash"),
    accountId: id,
    amount: positive,
    category: z.enum(["capital", "other_income", "expense", "withdrawal"]),
    description: name,
    planId: id.optional(),
  }),
  z.object({
    ...base,
    type: z.literal("transfer"),
    fromId: id,
    toId: id,
    amount: positive,
    note,
  }),
  z.object({
    ...base,
    type: z.literal("pocket"),
    archived: z.boolean().optional(),
    expectedAmount: money.optional(),
    reason: name.optional(),
    id: id.optional(),
    accountId: id,
    name,
    amount: money,
    target: money,
    protected: z.boolean(),
  }),
  z.object({
    ...base,
    type: z.literal("debt"),
    ...debtFields,
    proceedsAccountId: id.optional(),
  }),
  z.object({
    ...base,
    type: z.literal("debtPayment"),
    debtId: id,
    accountId: id,
    amount: positive.optional(),
    principal: money.default(0),
    interest: money.default(0),
    fees: money.default(0),
    planId: id.optional(),
  }),
  z.object({
    ...base,
    type: z.literal("plan"),
    recurringRuleId: id.optional(),
    name,
    amount: positive,
    category: z.enum(["production", "operating", "debt"]),
    mandatory: z.boolean(),
    debtId: z.union([id, z.literal("")]),
    pocketId: z.union([id, z.literal("")]),
  }),
  z.object({
    ...base,
    type: z.literal("cancelPlan"),
    planId: id,
    reason: name,
  }),
  z.object({
    ...base,
    type: z.literal("rules"),
    weights: z
      .tuple([money, money, money, money, money])
      .refine(
        (w) => w.reduce((a, b) => a + b, 0) === 100,
        "Total bobot wajib 100%.",
      ),
    horizon: z.number().int().min(1).max(90),
    productionReserve: money,
    businessName: name,
    directSales: z.boolean(),
  }),
  z.object({ ...base, type: z.literal("priority") }),
  z.object({
    ...base,
    type: z.literal("period"),
    status: z.enum(["verified", "locked", "unlock"]),
    reason: name,
  }),
  z.object({
    ...base,
    type: z.literal("reverseCash"),
    reclassifyTo: z.enum(["expense", "withdrawal"]).optional(),
    expectedCategory: z.enum(["expense", "withdrawal"]).optional(),
    sourceId: id,
    reason: name,
  }),
  z.object({
    ...base,
    type: z.literal("directSale"),
    orderId: id.optional(),
    outletId: id.optional(),
    accountId: id.optional(),
    customer: note,
    amountReceived: money,
    ...stockSelection,
  }),
]);
export type Command = z.infer<typeof commandSchema>;

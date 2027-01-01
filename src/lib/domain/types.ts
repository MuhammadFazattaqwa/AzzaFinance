export type Role = "owner" | "operator";
export type Actor = { id: string; businessId: string; role: Role };
export type Entity = { id: string };
export type Product = Entity & {
  name: string;
  unit: string;
  price: number;
  active: boolean;
};
export type Material = Entity & {
  lastCountedAt?: string;
  lastCountSource?: string;
  referencePrice?: number;
  name: string;
  unit: string;
  qty: string;
  value: number;
  active: boolean;
};
export type Outlet = Entity & {
  name: string;
  contact: string;
  schedule: string;
  active: boolean;
  prices: Record<string, number>;
};
export type Account = Entity & {
  archived?: boolean;
  isSettlement?: boolean;
  name: string;
  kind: "cash" | "bank" | "savings";
  protected: boolean;
};
export type CashEntry = Entity & {
  receiptId?: string;
  offsetIds?: string[];
  source: string;
  date: string;
  accountId: string;
  amount: number;
  category: string;
  description: string;
  reversalOf?: string;
};
export type Purchase = Entity & {
  dailyOnly?: boolean;
  date: string;
  supplier?: string;
  lines: { materialId: string; qty: string; amount: number }[];
  total: number;
  credit: boolean;
};
export type Batch = Entity & {
  targets?: ProductionTarget[];
  uncosted?: boolean;
  date: string;
  note: string;
  inputs: { materialId: string; qty: string; cost: number }[];
  directCost: number;
  totalCost: number;
  estimated: boolean;
  lotIds: string[];
};
export type Lot = Entity & {
  returnedStock?: {
    id: string;
    source: string;
    date: string;
    expiresOn: string;
    receivedQty: number;
    qty: number;
  }[];
  uncosted?: boolean;
  batchId: string;
  productId: string;
  qty: number;
  ready: number;
  totalCost: number;
  disposed: number;
  disposedCost: number;
  estimated: boolean;
  expiresOn: string;
};
export type ProductionTarget = {
  productId: string;
  targetQty: number;
  returnedQty: number;
  otherReadyQty: number;
  stockBefore: number;
  producedQty: number;
};
export type Delivery = Entity & {
  orderId?: string;
  date: string;
  outletId: string;
  note: string;
  lines: {
    stockTaken?: { returnedId: string; qty: number }[];
    id: string;
    lotId: string;
    qty: number;
    price: number;
    sold: number;
    returned: number;
    damaged: number;
  }[];
};
export type Reconciliation = Entity & {
  returnPolicy?: "next_day";
  deliveryId: string;
  date: string;
  salesDate: string;
  note: string;
  lines: {
    returnedExpiresOn?: string;
    saleable?: boolean;
    lineId: string;
    sold: number;
    returned: number;
    damaged: number;
    remaining: number;
  }[];
};
export type Sale = Entity & {
  orderId?: string;
  uncosted?: boolean;
  source: string;
  date: string;
  outletId: string;
  lotId: string;
  productId: string;
  qty: number;
  price: number;
  amount: number;
  cost: number;
  estimated: boolean;
};
export type Loss = Entity & {
  uncosted?: boolean;
  source: string;
  date: string;
  lotId: string;
  qty: number;
  cost: number;
};
export type Receipt = Entity & {
  orderId?: string;
  grossAmount?: number;
  source: string;
  date: string;
  outletId: string;
  accountId: string;
  amount: number;
  note: string;
};
export type Allocation = Entity & {
  receiptId: string;
  saleId: string;
  amount: number;
};
export type Pocket = Entity & {
  archived?: boolean;
  name: string;
  accountId: string;
  amount: number;
  target: number;
  protected: boolean;
};
export type Debt = Entity & {
  balanceKnown?: boolean;
  balanceAsOf?: string;
  status?: "active" | "settled";
  creditor: string;
  principal: number;
  interest: number;
  fees: number;
  dueDate: string;
  minimum: number;
  operatingImpact: number | null;
  risk: number | null;
  interestFactor: number | null;
  commitment: number | null;
  criticalReason: string;
  allowExtra: boolean;
  terms: string;
  source: string;
};
export type DebtPayment = Entity & {
  source?: string;
  recurringPaymentId?: string;
  allocation?: "pending" | "applied";
  date: string;
  debtId: string;
  accountId: string | null;
  principal: number;
  interest: number;
  fees: number;
  amount: number;
};
export type Plan = Entity & {
  recurringRuleId?: string;
  name: string;
  date: string;
  amount: number;
  category: "production" | "operating" | "debt";
  mandatory: boolean;
  debtId: string;
  pocketId: string;
  status: "planned" | "realized" | "cancelled";
  realizationId: string;
};
export type Audit = Entity & {
  timestamp: string;
  actorId: string;
  role: Role;
  action: string;
  source: string;
  reason: string;
};
export type Operation = Entity & {
  cashCategoryChange?: {
    sourceId: string;
    ledgerId: string;
    date: string;
    fromCategory: string;
    toCategory: "expense" | "withdrawal";
  };
  accountChange?: { accountId: string; before: Account; after: Account };
  pocketChange?: { pocketId: string; before: Pocket; after: Pocket };
  returnStockRecovery?: {
    lotId: string;
    returns: { source: string; qty: number; date: string }[];
  };
  deliveryCorrection?: {
    deliveryId: string;
    before: Delivery;
    after: Delivery;
  };
  receiptDeductionCorrection?: {
    receiptId: string;
    amount: number;
    previousAmount: number;
    netAmount: number;
  };
  productionStockCorrection?: {
    lotId: string;
    originSourceId: string;
    previousQty: number;
    qty: number;
    previousReady: number;
    ready: number;
  };
  productUnitCorrection?: {
    productId: string;
    previousUnit: string;
    unit: string;
  };
  materialCount?: {
    items: {
      materialId: string;
      beforeQty: string;
      beforeValue: number;
      remainingQty: string;
      remainingValue: number;
      usedQty: string;
      usedCost: number;
    }[];
  };
  openingCorrection?: {
    sourceId: string;
    materialId: string;
    previousQty: string;
    previousValue: number;
    qty: string;
    value: number;
    openingDate?: string;
  };
  openingRecovery?: boolean;
  openingSnapshot?: { materialId: string; qty: string; value: number };
  key: string;
  fingerprint: string;
  type: string;
  date: string;
  timestamp: string;
  actorId: string;
  reversedBy?: string;
};
export type Rules = {
  weights: [number, number, number, number, number];
  horizon: number;
  productionReserve: number;
  version: number;
};
export type PriorityRun = Entity & {
  timestamp: string;
  date: string;
  rules: Rules;
  inputs: {
    cash: number;
    protected: number;
    operating: number;
    debts: Debt[];
    recurring?: {
      rules: RecurringRule[];
      charges: RecurringCharge[];
      payments: RecurringPayment[];
      attendance: Attendance[];
      holidays?: BusinessHoliday[];
    };
    plans?: Plan[];
    pockets?: Pocket[];
  };
  result: PriorityResult;
};
export type PriorityRow = {
  id: string;
  creditor: string;
  tier: number;
  score: number;
  maxScore: number;
  missing: string[];
  reasons: string[];
  dueDate: string;
  minimum: number;
  balance: number;
  suggested: number;
  shortfall: number;
  label: string;
};
export type PriorityResult = {
  budget: number;
  cash: number;
  protected: number;
  operating: number;
  operatingShortfall: number;
  minimum: number;
  shortfall: number;
  remaining: number;
  rows: PriorityRow[];
};
export type RecurringRule = Entity & {
  debtId?: string;
  code: string;
  name: string;
  frequency: "daily" | "weekly" | "fortnightly" | "monthly" | "interval";
  amount: number;
  method: "cash" | "outlet_offset";
  outletId: string;
  ongoing: boolean;
  attendanceRequired: boolean;
  effectiveFrom: string;
  scheduleFrom?: string;
  anchorDate: string;
  weekday?: number;
  monthDay?: number;
  monthEnd?: boolean;
  intervalDays?: number;
  status: "active" | "settled";
  settledOn: string;
  note: string;
};
export type RecurringCharge = Entity & {
  ruleId: string;
  date: string;
  name: string;
  amount: number;
  method: RecurringRule["method"];
};
export type RecurringPayment = Entity & {
  debtPaymentId?: string;
  source: string;
  chargeId: string;
  ruleId: string;
  date: string;
  amount: number;
  method: RecurringRule["method"];
  accountId: string;
  outletId: string;
  classification: "unclassified" | "expense" | "withdrawal" | "debt";
  note: string;
};
export type Attendance = Entity & {
  ruleId: string;
  date: string;
  status: "present" | "absent";
  note: string;
};
export type OutletOffset = Entity & {
  source: string;
  paymentId: string;
  date: string;
  outletId: string;
  amount: number;
};
export type OffsetAllocation = Entity & {
  offsetId: string;
  saleId: string;
  amount: number;
};
export type State = {
  actualBelanjaPayments?: boolean;
  deliveryEditing?: boolean;
  orders: CustomerOrder[];
  holidays: BusinessHoliday[];
  businessId: string;
  businessName: string;
  revision: number;
  rules: Rules;
  directSales: boolean;
  products: Product[];
  materials: Material[];
  outlets: Outlet[];
  accounts: Account[];
  purchases: Purchase[];
  batches: Batch[];
  lots: Lot[];
  deliveries: Delivery[];
  reconciliations: Reconciliation[];
  sales: Sale[];
  losses: Loss[];
  receipts: Receipt[];
  allocations: Allocation[];
  ledger: CashEntry[];
  pockets: Pocket[];
  debts: Debt[];
  debtPayments: DebtPayment[];
  plans: Plan[];
  audit: Audit[];
  operations: Operation[];
  recurringRules: RecurringRule[];
  recurringCharges: RecurringCharge[];
  recurringPayments: RecurringPayment[];
  attendance: Attendance[];
  offsets: OutletOffset[];
  offsetAllocations: OffsetAllocation[];
  drafts: (Entity & {
    kind: string;
    payload: Record<string, unknown>;
    createdBy: string;
    role: Role;
    status: "draft" | "posted" | "archived";
    postedSource: string;
    date: string;
  })[];
  movements: (Entity & {
    uncosted?: boolean;
    reversalOf?: string;
    source: string;
    date: string;
    itemType: "material" | "product";
    itemId: string;
    lotId: string;
    from: string;
    to: string;
    qty: string;
    cost: number;
  })[];
  runs: PriorityRun[];
  periods: {
    id: string;
    date: string;
    status: "verified" | "locked";
    reason: string;
  }[];
};
export const collections = [
  "orders",
  "holidays",
  "products",
  "materials",
  "outlets",
  "accounts",
  "purchases",
  "batches",
  "lots",
  "deliveries",
  "reconciliations",
  "sales",
  "losses",
  "receipts",
  "allocations",
  "ledger",
  "pockets",
  "debts",
  "debtPayments",
  "plans",
  "audit",
  "operations",
  "runs",
  "periods",
  "drafts",
  "movements",
  "recurringRules",
  "recurringCharges",
  "recurringPayments",
  "attendance",
  "offsets",
  "offsetAllocations",
] as const;
export type CustomerOrder = Entity & {
  fulfillment?: "sale";
  date: string;
  dueDate: string;
  kind: "outlet" | "direct";
  outletId: string;
  customer: string;
  note: string;
  status: "open" | "cancelled";
  cancelledOn?: string;
  cancelReason?: string;
  lines: { productId: string; qty: number; price: number }[];
};
export type BusinessHoliday = Entity & {
  from: string;
  to: string;
  reason: string;
  skippedRuleIds: string[];
  status: "active" | "cancelled";
};
export function emptyState(businessId: string): State {
  const data = Object.fromEntries(collections.map((k) => [k, []]));
  return {
    ...data,
    businessId,
    deliveryEditing: true,
    actualBelanjaPayments: true,
    businessName: "Azza Snack",
    revision: 0,
    directSales: true,
    rules: {
      weights: [30, 30, 20, 10, 10],
      horizon: 7,
      productionReserve: 0,
      version: 1,
    },
  } as State;
}

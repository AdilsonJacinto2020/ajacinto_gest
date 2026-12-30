export interface CartItem {
  id: string;
  catalogId: string;
  operator: "UNITEL" | "AFRICELL" | "ZAP" | "DSTV" | "PRODUTOS";
  name: string;
  category: string;
  price: number;
  recipient: string;
  quantity: number;
  productId?: string;
  unit?: string; // UN, KG, LT, CX, SC
}

export interface SalePointState {
  id: string;
  name: string;
  location: string;
  currentCashBalance: number;
  isOpen: boolean;
  assignedOperatorName?: string | null;
  currentOperatorName: string | null;
}

export interface CashExpenseRecord {
  id: string;
  salePointId: string;
  amount: number;
  reason: string;
  operatorName: string;
  createdAt: string;
}

export interface WalletState {
  id: string;
  type: "MSELLER" | "AFRIMONEY" | "TELPLAY_ZAP" | "CAIXA_GERAL";
  name: string;
  balance: number;
}

export interface TransferRecord {
  id: string;
  originName: string;
  destinationName: string;
  amount: number;
  createdAt: string;
  transferredBy: string;
  reason?: string;
}

export interface BalanceAdjustmentRecord {
  id: string;
  targetType: "SALE_POINT" | "WALLET";
  targetId?: string;
  targetName: string;
  previousBalance: number;
  newBalance: number;
  difference: number;
  reason: string;
  adjustedBy: string;
  createdAt: string;
}

export interface ShiftCloseReport {
  pointName: string;
  operatorName: string;
  openedAt?: string;
  closedAt: string;
  openingCash: number;
  calculatedCash: number;
  declaredCash: number;
  difference: number;
  totalSalesCash: number;
  totalExpenses: number;
}

export interface SaleInvoiceRecord {
  id: string;
  invoiceNumber: string;
  clientName: string;
  clientNif?: string;
  paymentMethod: string;
  total: number;
  operatorName: string;
  createdAt: string;
  notes?: string | null;
  status?: string;
  voidReason?: string | null;
  /** Data original (ISO) e forma de pagamento original, antes de formatadas para mostrar */
  createdAtIso?: string;
  paymentRaw?: string;
  clientPhone?: string | null;
  correctsNumber?: string | null;
  replacedByNumber?: string | null;
  salePoint?: {
    id: string;
    name: string;
  };
  items?: Array<{
    productId?: string | null;
    operator: string;
    productName: string;
    recipient: string;
    quantity: number;
    unit?: string | null;
    unitPrice: number;
    totalPrice: number;
  }>;
}

export interface InvestmentMovement {
  id: string;
  type: "JUROS" | "DEVOLUCAO";
  amount: number;
  note?: string | null;
  createdAt: string;
}

export interface InvestmentRecord {
  id: string;
  investorName: string;
  amount: number;
  monthlyRate: number;
  startDate: string;
  termMonths: number;
  notes?: string | null;
  returned: number;
  interestPaid: number;
  outstanding: number;
  monthlyInterest: number;
  movements: InvestmentMovement[];
}

export interface AuthUser {
  id: string;
  name: string;
  username: string;
  phone?: string | null;
  role: "ADMIN" | "OPERATOR" | "ACCOUNTANT";
  isActive: boolean;
  canSellBalance: boolean;
  canSellProducts: boolean;
  salePointId: string | null;
  salePointName: string | null;
}

export interface MyShift {
  id: string;
  pointId?: string;
  openedAt: string;
  openingCash: number;
  cashBalance: number | null;
}

export interface ProductRecord {
  id: string;
  name: string;
  code?: string | null;
  category?: string | null;
  salePrice: number;
  unit: string; // UN, KG, LT, CX, SC
  stock: number;
  isActive: boolean;
  costPrice?: number; // custo MÉDIO (só o administrador recebe)
  lastCost?: number | null;
  minStock?: number; // só o administrador recebe
  createdAt?: string;
}

export interface ProductInsight {
  productId: string;
  avgDaysToSell: number | null;
  soldLots: number;
  dailyRate: number;
  daysOfStock: number | null;
  lastSaleAt: string | null;
  stalled: boolean;
  idleDays: number;
  nextExpiry: string | null;
  daysToExpiry: number | null;
  expiring: boolean;
}

export interface ProductsSummary {
  stockValueCost: number;
  stockValueSale: number;
  expectedProfit: number;
  negativeCount: number;
  lowCount: number;
  belowCostCount: number;
  lowMarginCount: number;
  expiringCount: number;
  stalledCount: number;
  revenue30d: number;
  profit30d: number;
  loss30d: number;
  manualSales30d?: number;
  netProfit30d: number;
}

export interface StockMovementRecord {
  id: string;
  productId: string;
  productName: string;
  type: "ENTRADA" | "VENDA" | "ANULACAO" | "VENDA_MANUAL" | "PERDA" | "AJUSTE" | "INVENTARIO";
  quantity: number;
  stockAfter: number;
  unitCost: number | null;
  supplier?: string | null;
  note?: string | null;
  userName?: string | null;
  createdAt: string;
}

export interface InventoryStatus {
  due: boolean;
  overdue: boolean;
  isFriday: boolean;
  lastCountAt: string | null;
  lastCountBy: string | null;
  activeProducts: number;
}

export interface InventoryResult {
  id: string;
  createdAt: string;
  userName: string;
  totalDifference: number;
  valueDifference: number;
  salesValue?: number;
  lossValue?: number;
  lines: Array<{ productId: string; productName: string; expected: number; counted: number; difference: number; reason?: string | null; note?: string | null }>;
}

export interface InventoryLineInput {
  productId: string;
  counted: number;
  reason?: string; // VENDA | PERDA (faltas) · ENTRADA | ERRO (sobras)
  lossKind?: string;
  note?: string;
}

export interface SalesBreakdownPeriod {
  saldo: { total: number; docs: number };
  cantina: { invoiced: number; manual: number; total: number; profit: number; losses: number; netProfit: number; docs: number };
  faturacao: { issued: number; total: number; voided: number; voidedTotal: number };
}
export interface SalesBreakdown {
  today: SalesBreakdownPeriod;
  d7: SalesBreakdownPeriod;
  d30: SalesBreakdownPeriod;
}

export interface InventoryRecord extends InventoryResult {
  notes?: string | null;
}


// ===== Dinheiro (reserva, carteiras, postos, terceiros) =====
export interface MoneyPlace {
  key: string; // wallet:<id> | account:<id>
  id: string;
  name: string;
  balance: number;
  kind?: "RESERVA" | "POSTO" | "GUARDADO";
  type?: string;
}
export interface MoneyOverview {
  wallets: MoneyPlace[];
  accounts: MoneyPlace[];
  totals: { reserva: number; saldo: number; postos: number; stockCost: number; pointsCash: number; mine: number; guardado: number; withMe: number };
}
export interface MoneyEntryRecord {
  id: string;
  day: string;
  fromName: string | null;
  toName: string | null;
  amount: number;
  category: "TRANSFERENCIA" | "ENTRADA" | "SAIDA" | "ABERTURA" | "DEPOSITO_TERCEIRO" | "DEVOLUCAO_TERCEIRO";
  note: string | null;
  userName: string | null;
  createdAt: string;
}
export interface ClosingPreview {
  day: string;
  places: Array<{ key: string; name: string; balance: number }>;
  totals: MoneyOverview["totals"];
  movements: { count: number; in: number; out: number };
  sales: { saldo: number; cantina: number };
  closed: { id: string; userName: string; createdAt: string; totalDifference: number } | null;
}
export interface ClosingRecord {
  id: string;
  day: string;
  totalDifference: number;
  note: string | null;
  userName: string | null;
  createdAt: string;
}

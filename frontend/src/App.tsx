import { useState, useEffect, useCallback } from "react";
import { Operator, INITIAL_PRODUCTS, CatalogItem, COMPANY_INFO } from "./constants/catalog";
import {
  CartItem,
  SalePointState,
  WalletState,
  TransferRecord,
  BalanceAdjustmentRecord,
  SaleInvoiceRecord,
  InvestmentRecord,
  AuthUser,
  MyShift,
  ProductRecord,
  ProductsSummary,
  ProductInsight,
  MoneyOverview,
  MoneyEntryRecord,
  ClosingPreview,
  ClosingRecord,
  InventoryLineInput,
  SalesBreakdown,
  StockMovementRecord,
  InventoryStatus,
  InventoryResult,
  InventoryRecord,
} from "./types";
import { OperatorTabs, TabId } from "./components/OperatorTabs";
import { ProdutosVenda } from "./components/ProdutosVenda";
import { Investimentos } from "./components/Investimentos";
import { DefinicoesFatura } from "./components/DefinicoesFatura";
import { Login } from "./components/Login";
import { Operadores } from "./components/Operadores";
import { PainelOperador } from "./components/PainelOperador";
import { Estoque } from "./components/Estoque";
import { round3 } from "./utils/units";
import { Inventario } from "./components/Inventario";
import { ResumoVendas } from "./components/ResumoVendas";
import { Inicio } from "./components/Inicio";
import { Dinheiro } from "./components/Dinheiro";
import { ProductCatalog } from "./components/ProductCatalog";
import { CartDrawer } from "./components/CartDrawer";
import { PointShiftManager } from "./components/PointShiftManager";
import { ThermalReceipt } from "./components/ThermalReceipt";
import { ShiftReportModal } from "./components/ShiftReportModal";
import { ToastContainer, ToastMessage, ToastType } from "./components/Toast";
import { ShiftCloseReport } from "./types";
import { generateInvoicePDF, InvoicePrintData } from "./utils/pdfGenerator";
import { Smartphone } from "lucide-react";

import { api, API_BASE, ApiError, getToken, setToken } from "./api";
const PM_LABEL: Record<string, string> = {
  CASH: "Dinheiro",
  TPA: "Multicaixa",
  TRANSFER: "Transferência Express",
};

const fmtDate = (v?: string) => {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString("pt-AO");
};

type AppTab = "inicio" | "vender" | "caixa" | "stock" | "dinheiro" | "gestao";

export default function App() {
  const [activeOperator, setActiveOperator] = useState<TabId>("UNITEL");
  const [tab, setTab] = useState<AppTab>("vender");
  const [catalog] = useState<CatalogItem[]>(INITIAL_PRODUCTS);

  // Os dados vêm SEMPRE da base de dados, através do servidor.
  // Já não existem pontos, carteiras ou faturas "de demonstração" guardados só no telemóvel.
  const [points, setPoints] = useState<SalePointState[]>([]);
  const [activePointId, setActivePointId] = useState<string>("");
  const [wallets, setWallets] = useState<WalletState[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState(false);
  const [saving, setSaving] = useState(false);
  const [transfers, setTransfers] = useState<TransferRecord[]>([]);
  const [adjustments, setAdjustments] = useState<BalanceAdjustmentRecord[]>([]);
  const [invoices, setInvoices] = useState<SaleInvoiceRecord[]>([]);
  const [investments, setInvestments] = useState<InvestmentRecord[]>([]);
  const [invoiceFooter, setInvoiceFooter] = useState("");
  const [invoiceNotes, setInvoiceNotes] = useState("");

  // Sistema de Toasts Elegantes
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = (title: string, description?: string, type: ToastType = "info") => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    setToasts((prev) => [...prev, { id, title, description, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const fail = (title: string, e: unknown) =>
    showToast(title, e instanceof Error ? e.message : "Erro inesperado.", "error");

  // ---------- Sessão (login) ----------
  const [me, setMe] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authInfo, setAuthInfo] = useState<{ needsSetup: boolean; setupKeyRequired: boolean }>({ needsSetup: false, setupKeyRequired: false });
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [myShift, setMyShift] = useState<MyShift | null>(null);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [productsSummary, setProductsSummary] = useState<ProductsSummary | null>(null);
  const [productInsights, setProductInsights] = useState<ProductInsight[]>([]);
  const [breakdown, setBreakdown] = useState<SalesBreakdown | null>(null);
  const [money, setMoney] = useState<MoneyOverview | null>(null);
  const [moneyEntries, setMoneyEntries] = useState<MoneyEntryRecord[]>([]);
  const [closing, setClosing] = useState<ClosingPreview | null>(null);
  const [closings, setClosings] = useState<ClosingRecord[]>([]);
  const [caixaView, setCaixaView] = useState<"turnos" | "faturas">("turnos");
  const [inventories, setInventories] = useState<InventoryRecord[]>([]);
  const [inventoryStatus, setInventoryStatus] = useState<InventoryStatus | null>(null);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [whatsapp, setWhatsapp] = useState("");

  const checkAuth = useCallback(async () => {
    try {
      if (getToken()) {
        try {
          setMe(await api<AuthUser>("/auth/me"));
          return;
        } catch (e) {
          if (e instanceof Error && /ligação/i.test(e.message)) {
            setOffline(true);
            return;
          }
          setToken(null);
        }
      }
      setAuthInfo(await api("/auth/status"));
      setOffline(false);
    } catch {
      setOffline(true);
    } finally {
      setAuthReady(true);
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    checkAuth();
    const onExpired = () => {
      setMe(null);
      setCart([]);
      checkAuth();
    };
    window.addEventListener("auth-expired", onExpired);
    return () => window.removeEventListener("auth-expired", onExpired);
  }, [checkAuth]);

  const logout = () => {
    setToken(null);
    setMe(null);
    setCart([]);
    setPoints([]);
    setInvoices([]);
    checkAuth();
  };

  const changePassword = async () => {
    const current = window.prompt("Senha actual:");
    if (!current) return;
    const next = window.prompt("Nova senha (mínimo 6 caracteres):");
    if (!next) return;
    try {
      await api("/auth/change-password", { body: { current, next } });
      showToast("Senha alterada", "Use a nova senha da próxima vez.", "success");
    } catch (e) {
      fail("Não foi possível mudar a senha", e);
    }
  };

  // Lê tudo da base de dados. É chamado ao abrir, ao voltar à app e depois de cada gravação,
  // por isso o que se vê no ecrã é sempre o que está guardado.
  // O administrador carrega tudo; o operador só o que lhe diz respeito.
  const loadAll = useCallback(async () => {
    if (!me) return;
    const admin = me.role === "ADMIN";
    try {
      const [pts, wls, trs, adj, inv, invs, cfg, usrs, ms, prods, psum, invList, invStatus, bdown, pins, mOv, mEn, mCl, mCls] = await Promise.all([
        api<SalePointState[]>("/points"),
        admin ? api<WalletState[]>("/wallets") : Promise.resolve([] as WalletState[]),
        admin ? api<TransferRecord[]>("/transfers") : Promise.resolve([] as TransferRecord[]),
        admin ? api<BalanceAdjustmentRecord[]>("/points/adjustments") : Promise.resolve([] as BalanceAdjustmentRecord[]),
        api<SaleInvoiceRecord[]>("/invoices"),
        admin ? api<InvestmentRecord[]>("/investments").catch(() => [] as InvestmentRecord[]) : Promise.resolve([] as InvestmentRecord[]),
        api<{ invoiceFooter: string; whatsappNumber?: string }>("/settings").catch(() => ({ invoiceFooter: "", whatsappNumber: "" })),
        admin ? api<AuthUser[]>("/users").catch(() => [] as AuthUser[]) : Promise.resolve([] as AuthUser[]),
        admin ? Promise.resolve({ shift: null }) : api<{ shift: MyShift | null }>("/points/my-shift"),
        api<ProductRecord[]>("/products").catch(() => [] as ProductRecord[]),
        admin ? api<ProductsSummary>("/products/summary").catch(() => null) : Promise.resolve(null),
        admin ? api<InventoryRecord[]>("/inventory").catch(() => [] as InventoryRecord[]) : Promise.resolve([] as InventoryRecord[]),
        api<InventoryStatus>("/inventory/status").catch(() => null),
        admin ? api<SalesBreakdown>("/invoices/breakdown").catch(() => null) : Promise.resolve(null),
        admin ? api<ProductInsight[]>("/products/insights").catch(() => [] as ProductInsight[]) : Promise.resolve([] as ProductInsight[]),
        admin ? api<MoneyOverview>("/money/overview").catch(() => null) : Promise.resolve(null),
        admin ? api<MoneyEntryRecord[]>("/money/entries").catch(() => [] as MoneyEntryRecord[]) : Promise.resolve([] as MoneyEntryRecord[]),
        admin ? api<ClosingPreview>("/money/closing").catch(() => null) : Promise.resolve(null),
        admin ? api<ClosingRecord[]>("/money/closings").catch(() => [] as ClosingRecord[]) : Promise.resolve([] as ClosingRecord[]),
      ]);
      setProducts(prods);
      setProductsSummary(psum);
      setProductInsights(pins);
      setBreakdown(bdown);
      setMoney(mOv);
      setMoneyEntries(mEn);
      setClosing(mCl);
      setClosings(mCls);
      setInventories(invList);
      setInventoryStatus(invStatus);
      setWhatsapp(cfg.whatsappNumber || "");
      setInvestments(invs);
      setInvoiceFooter(cfg.invoiceFooter || "");
      setUsers(usrs);
      setMyShift(ms.shift);
      setPoints(pts.map((p) => ({ ...p, currentCashBalance: Number(p.currentCashBalance) })));
      setWallets(wls.map((w) => ({ ...w, balance: Number(w.balance) })));
      setTransfers(trs.map((t) => ({ ...t, amount: Number(t.amount), createdAt: fmtDate(t.createdAt) })));
      setAdjustments(
        adj.map((a) => ({
          ...a,
          previousBalance: Number(a.previousBalance),
          newBalance: Number(a.newBalance),
          difference: Number(a.difference),
          createdAt: fmtDate(a.createdAt),
        }))
      );
      setInvoices(
        inv.map((i) => ({
          ...i,
          total: Number(i.total),
          paymentMethod: PM_LABEL[i.paymentMethod] ?? i.paymentMethod,
          createdAt: fmtDate(i.createdAt),
          createdAtIso: i.createdAt,
          paymentRaw: i.paymentMethod,
          items: i.items?.map((it) => ({
            ...it,
            unitPrice: Number(it.unitPrice),
            totalPrice: Number(it.totalPrice),
          })),
        }))
      );
      setActivePointId((cur) => (pts.some((p) => p.id === cur) ? cur : pts[0]?.id ?? ""));
      setOffline(false);
    } catch {
      setOffline(true);
    } finally {
      setLoaded(true);
    }
  }, [me]);

  useEffect(() => {
    if (!me) return;
    loadAll();
    const onVisible = () => {
      if (document.visibilityState === "visible") loadAll();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [loadAll, me]);

  const isAdmin = me?.role === "ADMIN";
  const allowedTabs: TabId[] = isAdmin
    ? ["UNITEL", "AFRICELL", "ZAP", "DSTV", "PRODUTOS"]
    : [
        ...(me?.canSellBalance ? (["UNITEL", "AFRICELL", "ZAP", "DSTV"] as TabId[]) : []),
        ...(me?.canSellProducts ? (["PRODUTOS"] as TabId[]) : []),
      ];
  // Separadores: o administrador abre em Gestão, o operador em Vender
  const tabs: Array<{ id: AppTab; label: string; icon: string; badge?: boolean }> = isAdmin
    ? [
        { id: "inicio", label: "Início", icon: "🏠", badge: !!closing && !closing.closed },
        { id: "vender", label: "Vender", icon: "🛒" },
        { id: "caixa", label: "Caixa", icon: "🧾" },
        { id: "stock", label: "Stock", icon: "📦", badge: !!inventoryStatus?.due },
        { id: "dinheiro", label: "Dinheiro", icon: "💰" },
        { id: "gestao", label: "Gestão", icon: "⚙️" },
      ]
    : [
        { id: "vender", label: "Vender", icon: "🛒" },
        { id: "caixa", label: "Turno", icon: "💵" },
        ...(me?.canSellProducts ? [{ id: "stock" as AppTab, label: "Stock", icon: "📦", badge: !!inventoryStatus?.due }] : []),
      ];
  useEffect(() => {
    if (me) setTab(me.role === "ADMIN" ? "inicio" : "vender");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id]);
  useEffect(() => {
    if (me && allowedTabs.length > 0 && !allowedTabs.includes(activeOperator)) setActiveOperator(allowedTabs[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);
  // Criar novo Ponto de Venda
  const handleCreatePoint = async (
    name: string,
    location: string,
    assignedOperator: string,
    initialCash: number
  ) => {
    try {
      const pt = await api<SalePointState>("/points", {
        body: { name, location, assignedOperatorName: assignedOperator, initialCash },
      });
      await loadAll();
      setActivePointId(pt.id);
      showToast("Ponto Criado", `Ponto "${name}" guardado na base de dados!`, "success");
    } catch (e) {
      fail("Não foi possível criar o ponto", e);
    }
  };

  // Atualizar / Renomear Ponto e alocar operador
  const handleUpdatePoint = async (
    pointId: string,
    name: string,
    location: string,
    assignedOperator: string
  ) => {
    try {
      await api(`/points/${pointId}/update`, {
        body: { name, location, assignedOperatorName: assignedOperator },
      });
      await loadAll();
      showToast("Ponto Atualizado", "Dados e responsável guardados com sucesso!", "success");
    } catch (e) {
      fail("Não foi possível atualizar o ponto", e);
    }
  };

  // Registar Saída / Despesa de Caixa no Ponto
  const handleAddExpense = async (
    pointId: string,
    amount: number,
    reason: string,
    operator: string
  ) => {
    try {
      await api(`/points/${pointId}/expenses`, {
        body: { amount, reason, operatorName: operator },
      });
      await loadAll();
      showToast("Saída Registada", `Valor: ${amount.toLocaleString("pt-AO")} Kz\nMotivo: ${reason}`, "info");
    } catch (e) {
      fail("Não foi possível registar a saída", e);
    }
  };
  // Carrinho e Fatura
  const [cart, setCart] = useState<CartItem[]>([]);
  const [clientName, setClientName] = useState<string>("");
  const [clientNif, setClientNif] = useState<string>("");
  const [clientPhone, setClientPhone] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "TPA" | "TRANSFER">("CASH");

  const [thermalData, setThermalData] = useState<InvoicePrintData | null>(null);
  const [shiftReport, setShiftReport] = useState<ShiftCloseReport | null>(null);

  // Produtos do stock (cantina): vêm do cadastro, sem operadora nem destinatário.
  // Têm fatura própria: não se misturam com recargas.
  const handleAddProduct = (product: ProductRecord, qty = 1) => {
    if (cart.some((it) => it.operator !== "PRODUTOS")) {
      showToast("Fatura de recargas aberta", "Termine ou esvazie a fatura atual antes de vender produtos.", "error");
      return;
    }
    setCart((prev) => {
      const existing = prev.find((it) => it.productId === product.id);
      if (existing) return prev.map((it) => (it.id === existing.id ? { ...it, quantity: round3(it.quantity + qty) } : it));
      return [
        ...prev,
        { id: `prod-${product.id}`, catalogId: "produto", operator: "PRODUTOS", name: product.name, category: "Produtos", price: product.salePrice, recipient: "", quantity: qty, productId: product.id, unit: product.unit },
      ];
    });
  };

  const handleCreateProduct = async (d: any) => {
    try {
      await api("/products", { body: d });
      await loadAll();
      showToast("Produto criado", `${d.name} já pode ser vendido.`, "success");
    } catch (e) {
      fail("Não foi possível criar o produto", e);
    }
  };
  const handleUpdateProduct = async (id: string, d: any) => {
    try {
      await api(`/products/${id}/update`, { body: d });
      await loadAll();
      showToast("Produto atualizado", "Alterações guardadas.", "success");
    } catch (e) {
      fail("Não foi possível atualizar o produto", e);
    }
  };
  const handleProductEntry = async (id: string, d: any) => {
    try {
      await api(`/products/${id}/entry`, { body: d });
      await loadAll();
      showToast("Entrada registada", `+${d.quantity} no stock.`, "success");
    } catch (e) {
      fail("Não foi possível registar a entrada", e);
    }
  };
  const handleAdjustStock = async (id: string, newStock: number, reason: string) => {
    try {
      await api(`/products/${id}/adjust`, { body: { newStock, reason } });
      await loadAll();
      showToast("Stock corrigido", `Novo stock: ${newStock}.`, "success");
    } catch (e) {
      fail("Não foi possível corrigir o stock", e);
    }
  };
  const handleMoneyMove = async (d: any) => {
    try {
      await api("/money/move", { body: d });
      await loadAll();
      showToast("Movimento registado", "O dinheiro foi movido e ficou no diário.", "success");
    } catch (e) {
      fail("Não foi possível registar o movimento", e);
    }
  };
  const handleCreateMoneyAccount = async (d: any) => {
    try {
      await api("/money/accounts", { body: d });
      await loadAll();
      showToast("Conta criada", "Já pode mover dinheiro para lá.", "success");
    } catch (e) {
      fail("Não foi possível criar a conta", e);
    }
  };
  const handleCloseDay = async (d: any) => {
    try {
      const r = await api<{ totalDifference: number }>("/money/closing", { body: d });
      await loadAll();
      showToast("Dia fechado", r.totalDifference === 0 ? "Tudo certo, sem diferenças." : `Diferença: ${Math.round(r.totalDifference).toLocaleString("pt-AO")} Kz.`, "success");
    } catch (e) {
      fail("Não foi possível fechar o dia", e);
    }
  };
  const handleConvertProduct = async (id: string, d: any) => {
    try {
      await api(`/products/${id}/convert`, { body: d });
      await loadAll();
      showToast("Unidade alterada", "Stock, custo e preço foram convertidos.", "success");
    } catch (e) {
      fail("Não foi possível mudar a unidade", e);
    }
  };
  const handleProductLoss = async (id: string, d: any) => {
    try {
      await api(`/products/${id}/loss`, { body: d });
      await loadAll();
      showToast("Perda registada", "O stock foi abatido e a perda conta no lucro.", "success");
    } catch (e) {
      fail("Não foi possível registar a perda", e);
    }
  };
  const loadMovements = (id: string) => api<StockMovementRecord[]>(`/products/movements?productId=${id}`);

  const handleInventory = async (lines: InventoryLineInput[], notes: string): Promise<InventoryResult | null> => {
    try {
      const r = await api<InventoryResult>("/inventory", { body: { lines, notes } });
      await loadAll();
      showToast("Correção de inventário guardada", r.totalDifference === 0 ? "Sem diferenças." : `Diferença: ${r.totalDifference}. Vendas à mão: ${Math.round(r.salesValue ?? 0).toLocaleString("pt-AO")} Kz · perdas: ${Math.round(r.lossValue ?? 0).toLocaleString("pt-AO")} Kz.`, r.totalDifference === 0 ? "success" : "info");
      return r;
    } catch (e) {
      fail("Não foi possível guardar o inventário", e);
      return null;
    }
  };

  const handleCreateInvestment = async (d: { investorName: string; amount: number; monthlyRate: number; termMonths: number; startDate: string; notes: string }) => {
    try {
      await api("/investments", { body: d });
      await loadAll();
      showToast("Investimento Registado", `${d.investorName}: ${d.amount.toLocaleString("pt-AO")} Kz guardado.`, "success");
    } catch (e) {
      fail("Não foi possível registar o investimento", e);
    }
  };

  const handleInvestmentMovement = async (id: string, type: "JUROS" | "DEVOLUCAO", amount: number, note: string) => {
    try {
      await api(`/investments/${id}/movements`, { body: { type, amount, note } });
      await loadAll();
      showToast("Pagamento Registado", `${type === "JUROS" ? "Juros" : "Devolução"}: ${amount.toLocaleString("pt-AO")} Kz.`, "success");
    } catch (e) {
      fail("Não foi possível registar o pagamento", e);
    }
  };

  const handleCreateUser = async (d: any) => {
    try {
      await api("/users", { body: d });
      await loadAll();
      showToast("Operador criado", `${d.name} já pode entrar com o utilizador "${String(d.username).toLowerCase()}".`, "success");
    } catch (e) {
      fail("Não foi possível criar o operador", e);
    }
  };

  const handleUpdateUser = async (id: string, d: any) => {
    try {
      await api(`/users/${id}/update`, { body: d });
      await loadAll();
      showToast("Operador atualizado", "Alterações guardadas.", "success");
    } catch (e) {
      fail("Não foi possível atualizar o operador", e);
    }
  };

  const handleSaveFooter = async (text: string, wa: string) => {
    try {
      await api("/settings", { body: { invoiceFooter: text, whatsappNumber: wa } });
      await loadAll();
      showToast("Definições guardadas", "O texto vai aparecer nas próximas faturas.", "success");
    } catch (e) {
      fail("Não foi possível guardar o texto", e);
    }
  };

  const handleVoidInvoice = async (invoiceId: string, invoiceNumber: string) => {
    const reason = window.prompt(`ANULAR a fatura ${invoiceNumber}\n\nEscreva o motivo (obrigatório). A fatura fica no histórico como ANULADA e o valor volta ao caixa/carteira.`);
    if (!reason || reason.trim().length < 3) {
      showToast("Anulação Cancelada", "Nada foi alterado.", "info");
      return;
    }
    try {
      await api(`/invoices/${invoiceId}/void`, { body: { reason: reason.trim() } });
      await loadAll();
      showToast("Fatura Anulada", `${invoiceNumber} ficou ANULADA. O número não será reutilizado.`, "success");
    } catch (e) {
      fail("Não foi possível anular", e);
    }
  };

  // ----- Correção de fatura (anular e refazer) -----
  const [correcting, setCorrecting] = useState<{ id: string; number: string; reason: string } | null>(null);

  const handleStartCorrection = (inv: SaleInvoiceRecord) => {
    const reason = window.prompt(
      `CORRIGIR a fatura ${inv.invoiceNumber}\n\nEscreva o que estava errado (obrigatório). A fatura original fica ANULADA e abre-se uma nova com os mesmos itens para corrigir.`
    );
    if (!reason || reason.trim().length < 3) {
      showToast("Correção cancelada", "Nada foi alterado.", "info");
      return;
    }
    const items = inv.items ?? [];
    setCart(
      items.map((it, idx) => ({
        id: `fix-${idx}-${Date.now()}`,
        catalogId: it.productId ? "produto" : "corrigir",
        operator: it.operator as CartItem["operator"],
        name: it.productName,
        category: it.productId ? "Produtos" : "Recargas",
        price: Number(it.unitPrice),
        recipient: it.recipient || "",
        quantity: Number(it.quantity),
        productId: it.productId ?? undefined,
        unit: it.unit ?? undefined,
      }))
    );
    setClientName(inv.clientName === "Consumidor Final" ? "" : inv.clientName);
    setClientNif(inv.clientNif ?? "");
    setClientPhone(inv.clientPhone ?? "");
    setInvoiceNotes(inv.notes ?? "");
    const pm = inv.paymentRaw;
    if (pm === "CASH" || pm === "TPA" || pm === "TRANSFER") setPaymentMethod(pm);
    if (items.some((it) => it.productId)) setActiveOperator("PRODUTOS");
    setCorrecting({ id: inv.id, number: inv.invoiceNumber, reason: reason.trim() });
    setTab("vender");
    showToast("A corrigir " + inv.invoiceNumber, "Mude o que está errado e confirme. A original só é anulada quando emitir a nova.", "info");
  };

  const cancelCorrection = () => {
    setCorrecting(null);
    setCart([]);
    setClientName("");
    setClientNif("");
    setClientPhone("");
    setInvoiceNotes("");
  };

  const handleAddToCart = (product: CatalogItem, customPrice?: number) => {
    if (cart.some((it) => it.operator === "PRODUTOS")) {
      showToast("Fatura de produtos aberta", "Termine ou esvazie a fatura de produtos antes de adicionar recargas.", "error");
      return;
    }
    const finalPrice = customPrice !== undefined && customPrice > 0 ? customPrice : product.price;

    setCart((prev) => [
      ...prev,
      {
        id: `${product.id}-${Date.now()}`,
        catalogId: product.id,
        operator: product.operator,
        name: product.name,
        category: product.category,
        price: finalPrice,
        recipient: "",
        quantity: 1,
      },
    ]);
  };

  const handleUpdateQuantity = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((it) => {
          if (it.id === id) {
            const newQ = round3(it.quantity + delta);
            return newQ > 0 ? { ...it, quantity: newQ } : null;
          }
          return it;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const handleUpdateRecipient = (id: string, recipient: string) => {
    setCart((prev) =>
      prev.map((it) => (it.id === id ? { ...it, recipient } : it))
    );
  };

  const handleRemoveItem = (id: string) => {
    setCart((prev) => prev.filter((it) => it.id !== id));
  };

  const handleOpenShift = async (pointId: string, operatorName: string, openingCash: number) => {
    try {
      await api(`/points/${pointId}/open`, { body: { operatorName, openingCash } });
      await loadAll();
      showToast("Turno Aberto", `Operador: ${operatorName}`, "success");
    } catch (e) {
      fail("Não foi possível abrir o turno", e);
    }
  };

  const handleCloseShift = async (pointId: string, declaredCash: number) => {
    const point = points.find((p) => p.id === pointId);

    try {
      const data = await api<any>(`/points/${pointId}/close`, { body: { declaredCash } });
      const calculated = Number(data?.calculatedCash ?? point?.currentCashBalance ?? 0);
      const diff = declaredCash - calculated;

      // Gerar relatório de fecho para exibição e impressão de comprovativo
      const report: ShiftCloseReport = {
        pointName: point?.name || "Ponto de Venda",
        operatorName: me?.name || point?.currentOperatorName || "Operador",
        closedAt: new Date().toLocaleString("pt-AO"),
        openingCash: Number(data?.shift?.openingCash ?? 0),
        calculatedCash: calculated,
        declaredCash,
        difference: diff,
        totalSalesCash: Math.max(0, calculated),
        totalExpenses: 0,
      };

      setShiftReport(report);
      showToast(
        diff === 0 ? "Turno Encerrado (Sem Quebra)" : diff > 0 ? "Sobra de Caixa Registada" : "Quebra de Caixa Registada",
        `Operador: ${report.operatorName}\nDeclarado: ${declaredCash.toLocaleString("pt-AO")} Kz (Dif: ${diff.toLocaleString("pt-AO")} Kz)`,
        diff === 0 ? "success" : "info"
      );
      await loadAll();
    } catch (e) {
      fail("Não foi possível encerrar o turno", e);
    }
  };

  const handleTransferBalance = async (
    originName: string,
    destinationName: string,
    amount: number,
    operator: string,
    reason?: string
  ) => {
    try {
      await api("/transfers", {
        body: { originName, destinationName, amount, transferredBy: operator, reason },
      });
      await loadAll();
      showToast(
        "Transferência Efetuada",
        `Montante: ${amount.toLocaleString("pt-AO")} Kz\n[${originName}] ➔ [${destinationName}]`,
        "success"
      );
    } catch (e) {
      fail("Transferência não efetuada", e);
    }
  };

  // Ajustar Saldo de Ponto com Histórico
  const handleAdjustPointBalance = async (
    pointId: string,
    newBalance: number,
    reason: string,
    operator: string
  ) => {
    const pt = points.find((p) => p.id === pointId);
    try {
      await api(`/points/${pointId}/adjust-balance`, {
        body: { newBalance, reason, operatorName: operator },
      });
      await loadAll();
      showToast(
        "Saldo Retificado",
        `Ponto: "${pt?.name}"\nNovo Saldo: ${newBalance.toLocaleString("pt-AO")} Kz\nMotivo: ${reason}`,
        "success"
      );
    } catch (e) {
      fail("Não foi possível retificar o saldo", e);
    }
  };

  // Ajustar Saldo de Carteira com Histórico
  const handleAdjustWalletBalance = async (
    walletId: string,
    newBalance: number,
    reason: string,
    operator: string
  ) => {
    const wl = wallets.find((w) => w.id === walletId);
    try {
      await api(`/wallets/${walletId}/adjust-balance`, {
        body: { newBalance, reason, operatorName: operator },
      });
      await loadAll();
      showToast(
        "Carteira Retificada",
        `Conta: "${wl?.name}"\nNovo Saldo: ${newBalance.toLocaleString("pt-AO")} Kz\nMotivo: ${reason}`,
        "success"
      );
    } catch (e) {
      fail("Não foi possível retificar a carteira", e);
    }
  };

  // Reinicialização Geral de Dados
  // Só acontece a pedido explícito: confirmação "LIMPAR" (no ecrã) + chave de administrador
  // (definida no servidor em ADMIN_RESET_KEY). Sem a chave, o servidor recusa.
  const handleResetSystemData = async () => {
    const key = window.prompt(
      "REINICIAR TODOS OS DADOS\n\nIntroduza a chave de administrador (ADMIN_RESET_KEY) para confirmar.\nCancele para não apagar nada."
    );
    if (!key) {
      showToast("Reinicialização Cancelada", "Nada foi apagado.", "info");
      return;
    }
    try {
      await api("/admin/reset-data", {
        headers: { "x-admin-key": key },
        body: {
          confirm: "LIMPAR",
          operatorName: "Administrador",
          reason: "Reinicialização manual de saldos e histórico",
        },
      });
      setCart([]);
      await loadAll();
      showToast(
        "Sistema Reinicializado",
        "Saldos zerados (0 Kz), históricos limpos e numeração de faturas reiniciada.",
        "success"
      );
    } catch (e) {
      fail("Reinicialização recusada", e);
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0 || saving) return;

    const missingRecipient = cart.find((it) => it.operator !== "PRODUTOS" && !it.recipient.trim());
    if (missingRecipient) {
      showToast(
        "Destinatário em Falta",
        `Por favor preencha o número do telemóvel ou cartão para "${missingRecipient.name}"!`,
        "error"
      );
      return;
    }

    const currentPoint = points.find((p) => p.id === activePointId) || points[0];
    if (!currentPoint) {
      showToast("Sem Ponto de Venda", "Não há ponto de venda carregado. Verifique a ligação ao servidor.", "error");
      return;
    }

    if (cart.some((it) => !(it.quantity > 0))) {
      showToast("Quantidade em falta", "Escreva a quantidade (ex.: 0,750 kg) em todos os itens.", "error");
      return;
    }
    const subtotal = Math.round(cart.reduce((acc, it) => acc + it.price * it.quantity, 0) * 100) / 100;
    setSaving(true);
    try {
      // A fatura só existe depois de o servidor a gravar. O número vem da base de dados.
      const invoiceBody = {
          clientName: clientName.trim() || "Consumidor Final",
          clientNif: clientNif.trim() || undefined,
          clientPhone: clientPhone.trim() || undefined,
          notes: invoiceNotes.trim() || undefined,
          paymentMethod,
          salePointId: currentPoint.id,
          operatorName: me?.name || currentPoint.currentOperatorName || "Operador",
          items: cart.map((it) => ({
            operator: it.operator,
            name: it.name,
            recipient: it.recipient.trim(),
            quantity: it.quantity,
            price: it.price,
            productId: it.productId,
          })),
      };
      let saved: any;
      try {
        saved = correcting
          ? await api<any>(`/invoices/${correcting.id}/correct`, { body: { ...invoiceBody, reason: correcting.reason } })
          : await api<any>("/invoices", { body: invoiceBody });
      } catch (e) {
        // Stock insuficiente: só o administrador pode autorizar a venda (o stock fica negativo e avisa)
        if (e instanceof ApiError && e.code === "STOCK_INSUFICIENTE" && isAdmin && window.confirm(`${e.message}\n\nVender mesmo assim? O stock fica NEGATIVO e fica registado.`)) {
          saved = await api<any>("/invoices", { body: { ...invoiceBody, allowNegativeStock: true } });
        } else {
          throw e;
        }
      }

      const printData: InvoicePrintData = {
        invoiceNumber: saved.invoiceNumber,
        date: fmtDate(saved.createdAt),
        clientName: saved.clientName || "Consumidor Final",
        clientNif: clientNif.trim() || undefined,
        clientPhone: clientPhone.trim() || undefined,
        paymentMethod: PM_LABEL[paymentMethod] ?? paymentMethod,
        operatorName: saved.operatorName || me?.name || "Operador",
        pointName: currentPoint.name,
        notes: invoiceNotes.trim() || undefined,
        footerText: invoiceFooter || undefined,
        items: cart.map((it) => ({
          operator: it.operator,
          productName: it.name,
          recipient: it.recipient.trim(),
          quantity: it.quantity,
          unit: it.unit,
          unitPrice: it.price,
          totalPrice: Math.round(it.price * it.quantity * 100) / 100,
        })),
        subtotal,
        taxRate: 0,
        taxAmount: 0,
        total: Number(saved.total ?? subtotal),
      };

      setThermalData(printData);
      showToast(
        correcting ? "Fatura corrigida" : "Venda Registada com Sucesso",
        correcting ? `${correcting.number} ficou ANULADA. Nova fatura ${printData.invoiceNumber} emitida.` : `Fatura ${printData.invoiceNumber} emitida e guardada!`,
        "success"
      );
      setCorrecting(null);
      setCart([]);
      setClientName("");
      setClientNif("");
      setClientPhone("");
      setInvoiceNotes("");
      await loadAll();
    } catch (e) {
      // Nada foi gravado: o carrinho fica como está para tentar de novo.
      fail("Fatura NÃO emitida", e);
    } finally {
      setSaving(false);
    }
  };

  if (!authReady) {
    return (
      <main className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        {offline ? (
          <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl p-4 text-xs space-y-2 max-w-sm mx-4">
            <p className="font-bold">⚠️ Sem ligação ao servidor.</p>
            <p>
              Servidor configurado: <span className="font-mono break-all">{API_BASE}</span>
            </p>
            <button onClick={checkAuth} className="px-3 py-1.5 bg-rose-600 text-white font-bold rounded-lg">
              Tentar de novo
            </button>
          </div>
        ) : (
          "A carregar…"
        )}
      </main>
    );
  }
  if (!me) {
    return (
      <>
        <Login needsSetup={authInfo.needsSetup} setupKeyRequired={authInfo.setupKeyRequired} onLoggedIn={setMe} />
        {offline && (
          <div className="fixed bottom-3 left-3 right-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl p-3 text-xs">
            Sem ligação ao servidor <span className="font-mono">{API_BASE}</span>.{" "}
            <button onClick={checkAuth} className="font-bold underline">
              Tentar de novo
            </button>
          </div>
        )}
      </>
    );
  }

  const currentProducts = catalog.filter((p) => p.operator === activeOperator);



  return (
    <main className="min-h-screen">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-36 sm:w-48 flex items-center">
              <img
                src="/logo.png"
                alt="ADIJACINTO Logo"
                className="max-h-full object-contain"
              />
            </div>
            <div className="hidden md:block pl-3 border-l border-slate-200">
              <span className="text-[11px] text-slate-500">
                NIF: {COMPANY_INFO.nif} | {COMPANY_INFO.address}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-right">
            <div className="leading-tight">
              <div className="text-xs font-bold text-slate-800">{me.name}</div>
              <div className="text-[10px] text-slate-500">{isAdmin ? "Administrador" : "Operador"}</div>
            </div>
            <button onClick={changePassword} className="text-[11px] font-semibold text-slate-600 border border-slate-200 rounded-lg px-2 py-1">
              Senha
            </button>
            <button onClick={logout} className="text-[11px] font-bold text-rose-700 border border-rose-200 rounded-lg px-2 py-1">
              Sair
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 pt-4 pb-24 space-y-4">
        {offline && (
          <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl p-3.5 text-xs space-y-2">
            <p className="font-bold">⚠️ Sem ligação à base de dados. Nada do que fizer agora será guardado.</p>
            <p className="text-rose-800">
              Servidor configurado: <span className="font-mono break-all">{API_BASE}</span>
            </p>
            <button
              onClick={loadAll}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg"
            >
              Tentar de novo
            </button>
          </div>
        )}

        {/* ===== INÍCIO (só administrador) ===== */}
        {tab === "inicio" && isAdmin && (
          <Inicio name={me.name} money={money} breakdown={breakdown} summary={productsSummary} inventoryStatus={inventoryStatus} closing={closing} goto={(t) => setTab(t)} />
        )}

        {/* ===== DINHEIRO (só administrador) ===== */}
        {tab === "dinheiro" && isAdmin && (
          <Dinheiro overview={money} entries={moneyEntries} closing={closing} closings={closings} onMove={handleMoneyMove} onCreateAccount={handleCreateMoneyAccount} onCloseDay={handleCloseDay} />
        )}

        {/* ===== VENDER ===== */}
        {tab === "vender" && (
          <>
          <div className="pt-2">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-bold text-slate-800 text-sm sm:text-base">
                Catálogo de Recargas & Planos
              </h3>
              <span className="text-xs text-slate-500 font-medium">
                Unitel • Africell • ZAP • DStv • Produtos
              </span>
            </div>

            {allowedTabs.length === 0 ? (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-3 text-xs mb-3">
                A sua conta ainda não tem permissão para vender. Fale com o administrador.
              </div>
            ) : (
              <OperatorTabs
                activeOperator={activeOperator}
                onChange={(op) => setActiveOperator(op)}
                allowed={allowedTabs}
              />
            )}
          </div>

          {correcting && (
            <div className="bg-amber-50 border-2 border-amber-300 text-amber-900 rounded-2xl p-3 mb-3 text-xs flex items-center justify-between gap-3">
              <div>
                <div className="font-black">A corrigir a fatura {correcting.number}</div>
                <div>Mude o que está errado e emita. A original só fica ANULADA quando a nova for emitida.</div>
              </div>
              <button type="button" onClick={cancelCorrection} className="shrink-0 bg-white border border-amber-300 rounded-xl px-3 py-2 font-bold">
                Cancelar
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8">
              {activeOperator === "PRODUTOS" ? (
                <ProdutosVenda products={products} isAdmin={isAdmin} onAdd={handleAddProduct} />
              ) : (
                <ProductCatalog
                  products={currentProducts}
                  onAddToCart={handleAddToCart}
                />
              )}
            </div>

            <div className="lg:col-span-4 lg:sticky lg:top-20">
              <CartDrawer
                cart={cart}
                clientName={clientName}
                clientNif={clientNif}
                clientPhone={clientPhone}
                paymentMethod={paymentMethod}
                notes={invoiceNotes}
                onNotesChange={setInvoiceNotes}
                onUpdateQuantity={handleUpdateQuantity}
                onSetQuantity={(id, q) => setCart((prev) => prev.map((it) => (it.id === id ? { ...it, quantity: Number.isFinite(q) ? Math.round(q * 1000) / 1000 : 0 } : it)))}
                onUpdateRecipient={handleUpdateRecipient}
                onRemoveItem={handleRemoveItem}
                onClientNameChange={setClientName}
                onClientNifChange={setClientNif}
                onClientPhoneChange={setClientPhone}
                onPaymentMethodChange={setPaymentMethod}
                onCheckout={handleCheckout}
              />
            </div>
          </div>
          </>
        )}

        {/* ===== CAIXA / TURNO ===== */}
        {tab === "caixa" && (
          <>
          {isAdmin && (
            <div className="grid grid-cols-2 gap-1 bg-slate-100 rounded-xl p-1">
              {([["turnos", "Turnos e carteiras"], ["faturas", "Faturas"]] as const).map(([k, l]) => (
                <button key={k} type="button" onClick={() => setCaixaView(k)} className={`rounded-lg py-2 text-xs font-bold ${caixaView === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{l}</button>
              ))}
            </div>
          )}
          {!isAdmin ? (
            <PainelOperador
              userName={me.name}
              point={points[0]}
              shift={myShift}
              invoices={invoices}
              onOpen={(pid, cash) => handleOpenShift(pid, me.name, cash)}
              onClose={(pid, declared) => handleCloseShift(pid, declared)}
              onExpense={(pid, amount, reason) => handleAddExpense(pid, amount, reason, me.name)}
              onCorrect={handleStartCorrection}
            />
          ) : points.length > 0 ? (
            <PointShiftManager
              view={isAdmin && caixaView === "faturas" ? "faturas" : "caixa"}
              points={points}
              wallets={wallets}
              transfers={transfers}
              adjustments={adjustments}
              invoices={invoices}
              activePointId={activePointId}
              onSelectPoint={setActivePointId}
              onOpenShift={handleOpenShift}
              onCloseShift={handleCloseShift}
              onTransferBalance={handleTransferBalance}
              onCreatePoint={handleCreatePoint}
              onUpdatePoint={handleUpdatePoint}
              onAddExpense={handleAddExpense}
              onAdjustPointBalance={handleAdjustPointBalance}
              onAdjustWalletBalance={handleAdjustWalletBalance}
              onResetSystemData={handleResetSystemData}
              onNotify={showToast}
              onVoidInvoice={handleVoidInvoice}
              onCorrectInvoice={handleStartCorrection}
            />
          ) : (
            !offline && (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 text-sm text-slate-600">
                {loaded ? "Ainda não há pontos de venda na base de dados." : "A carregar dados da base de dados…"}
              </div>
            )
          )}
          </>
        )}

        {/* ===== STOCK ===== */}
        {tab === "stock" && (
          <>
          {(isAdmin || me.canSellProducts) && products.length > 0 && (
            <Inventario
              status={inventoryStatus}
              products={products}
              whatsapp={whatsapp}
              open={inventoryOpen}
              onToggle={() => setInventoryOpen((v) => !v)}
              onSubmit={handleInventory}
            />
          )}
            {isAdmin && (
              <Estoque
          products={products}
          summary={productsSummary}
          inventories={inventories}
          onCreate={handleCreateProduct}
          onUpdate={handleUpdateProduct}
          onEntry={handleProductEntry}
          onAdjust={handleAdjustStock}
          onLoss={handleProductLoss}
          onConvert={handleConvertProduct}
          onRefresh={loadAll}
          insights={productInsights}
          loadMovements={loadMovements}
        />
            )}
          </>
        )}

        {/* ===== GESTÃO (só administrador) ===== */}
        {tab === "gestao" && isAdmin && (
          <>
            {breakdown && <ResumoVendas data={breakdown} />}
            <Operadores users={users} points={points} onCreate={handleCreateUser} onUpdate={handleUpdateUser} />
            <DefinicoesFatura footer={invoiceFooter} whatsapp={whatsapp} onSave={handleSaveFooter} />
            <Investimentos
          investments={investments}
          wallets={wallets}
          points={points}
          onCreate={handleCreateInvestment}
          onMovement={handleInvestmentMovement}
        />
            <div className="border-2 border-rose-200 bg-rose-50 rounded-2xl p-3 space-y-2">
              <div className="text-xs font-black uppercase text-rose-800">Zona de perigo</div>
              <p className="text-[11px] text-rose-800">Reiniciar dados apaga faturas, movimentos e zera saldos. Só use antes de começar a faturar a sério.</p>
           {!isAdmin ? (
             <PainelOperador
               userName={me.name}
               point={points[0]}
               shift={myShift}
               invoices={invoices}
               onOpen={(pid, cash) => handleOpenShift(pid, me.name, cash)}
               onClose={(pid, declared) => handleCloseShift(pid, declared)}
               onExpense={(pid, amount, reason) => handleAddExpense(pid, amount, reason, me.name)}
               onCorrect={handleStartCorrection}
             />
           ) : points.length > 0 ? (
             <PointShiftManager
               view="perigo"
               points={points}
               wallets={wallets}
               transfers={transfers}
               adjustments={adjustments}
               invoices={invoices}
               activePointId={activePointId}
               onSelectPoint={setActivePointId}
               onOpenShift={handleOpenShift}
               onCloseShift={handleCloseShift}
               onTransferBalance={handleTransferBalance}
               onCreatePoint={handleCreatePoint}
               onUpdatePoint={handleUpdatePoint}
               onAddExpense={handleAddExpense}
               onAdjustPointBalance={handleAdjustPointBalance}
               onAdjustWalletBalance={handleAdjustWalletBalance}
               onResetSystemData={handleResetSystemData}
               onNotify={showToast}
               onVoidInvoice={handleVoidInvoice}
               onCorrectInvoice={handleStartCorrection}
             />
           ) : (
             !offline && (
               <div className="bg-white border border-slate-200 rounded-2xl p-4 text-sm text-slate-600">
                 {loaded ? "Ainda não há pontos de venda na base de dados." : "A carregar dados da base de dados…"}
               </div>
             )
           )}
            </div>
          </>
        )}
      </div>

      {/* Barra de separadores */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 shadow-[0_-2px_8px_rgba(0,0,0,0.05)]">
        <div className="max-w-7xl mx-auto grid" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                window.scrollTo({ top: 0 });
              }}
              className={`relative py-2.5 flex flex-col items-center gap-0.5 text-[11px] font-bold ${tab === t.id ? "text-slate-900" : "text-slate-400"}`}
            >
              <span className="text-lg leading-none">{t.icon}</span>
              {t.label}
              {tab === t.id && <span className="absolute top-0 inset-x-6 h-0.5 bg-slate-900 rounded-full" />}
              {t.badge && <span className="absolute top-1.5 right-[28%] w-2.5 h-2.5 rounded-full bg-rose-500" />}
            </button>
          ))}
        </div>
      </nav>

      {thermalData && (
        <ThermalReceipt
          data={thermalData}
          onClose={() => setThermalData(null)}
          onUpdateDate={(newDate) => {
            setThermalData((prev) => (prev ? { ...prev, date: newDate } : null));
            setInvoices((prev) =>
              prev.map((inv) =>
                inv.invoiceNumber === thermalData.invoiceNumber
                  ? { ...inv, createdAt: newDate }
                  : inv
              )
            );
          }}
          onShowToast={showToast}
        />
      )}

      {shiftReport && (
        <ShiftReportModal
          report={shiftReport}
          onClose={() => setShiftReport(null)}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </main>
  );
}

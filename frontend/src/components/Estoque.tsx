import React, { useEffect, useState } from "react";
import { Package, ChevronDown, ChevronUp, AlertTriangle, RefreshCw } from "lucide-react";
import { InventoryRecord, ProductInsight, ProductRecord, ProductsSummary, StockMovementRecord } from "../types";
import { UNIT_LABEL, UNIT_SHORT, fmtQty, isDecimalUnit } from "../utils/units";

interface Props {
  products: ProductRecord[];
  summary: ProductsSummary | null;
  inventories: InventoryRecord[];
  onCreate: (d: any) => Promise<void>;
  onUpdate: (id: string, d: any) => Promise<void>;
  onEntry: (id: string, d: any) => Promise<void>;
  onAdjust: (id: string, newStock: number, reason: string) => Promise<void>;
  onLoss: (id: string, d: any) => Promise<void>;
  onConvert: (id: string, d: any) => Promise<void>;
  onRefresh: () => Promise<void> | void;
  insights: ProductInsight[];
  loadMovements: (id: string) => Promise<StockMovementRecord[]>;
}

const kz = (n: number) => `${Math.round(n).toLocaleString("pt-AO")} Kz`;
const inp = "border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white w-full";
const MV: Record<string, string> = { ENTRADA: "Entrada", VENDA: "Venda", ANULACAO: "Anulação", VENDA_MANUAL: "Venda à mão", PERDA: "Perda", AJUSTE: "Ajuste", INVENTARIO: "Inventário" };
const MIN_MARGIN = 15; // abaixo disto (em %) avisa a vermelho
const UNIT_ORDER = ["UN", "KG", "LT", "CX", "SC"];
const LOSS_KINDS: Array<[string, string]> = [["VALIDADE", "Fora de validade"], ["ESTRAGADO", "Estragado"], ["ROUBO", "Roubo / extravio"], ["OUTRO", "Outro"]];

/** Lucro por unidade, margem sobre a venda e quanto se ganha a mais sobre o custo. */
const calcProfit = (cost: number, sale: number) => {
  const profit = sale - cost;
  return { profit, margin: sale > 0 ? (profit / sale) * 100 : 0, markup: cost > 0 ? (profit / cost) * 100 : null as number | null };
};

const ProfitBox: React.FC<{ cost: number; sale: number; unit: string; stock?: number }> = ({ cost, sale, unit, stock }) => {
  const { profit, margin, markup } = calcProfit(cost, sale);
  const bad = profit < 0;
  const low = !bad && cost > 0 && margin < MIN_MARGIN;
  const u = UNIT_SHORT[unit] ?? "un";
  return (
    <div className={`rounded-xl border p-2.5 ${bad ? "bg-rose-50 border-rose-300" : low ? "bg-amber-50 border-amber-300" : "bg-emerald-50 border-emerald-200"}`}>
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className={`text-[10px] font-bold uppercase tracking-wide ${bad ? "text-rose-700" : low ? "text-amber-700" : "text-emerald-700"}`}>Lucro por {u}</div>
          <div className={`text-xl font-black leading-tight ${bad ? "text-rose-700" : low ? "text-amber-800" : "text-emerald-800"}`}>
            {profit < 0 ? "−" : ""}
            {kz(Math.abs(profit))}
          </div>
        </div>
        <div className="text-right text-[11px] font-semibold text-slate-700">
          <div>margem {margin.toFixed(1)}%</div>
          {markup !== null && <div>sobre o custo +{markup.toFixed(0)}%</div>}
        </div>
      </div>
      {stock !== undefined && stock > 0 && cost > 0 && (
        <div className="text-[11px] text-slate-700 mt-1">
          Lucro esperado do stock actual ({fmtQty(stock, unit)}): <strong>{kz(profit * stock)}</strong>
        </div>
      )}
      {bad && <div className="text-[11px] font-bold text-rose-700 mt-1">⚠ VENDA ABAIXO DO CUSTO: está a perder dinheiro em cada {u}.</div>}
      {low && <div className="text-[11px] font-bold text-amber-800 mt-1">⚠ Margem baixa (menos de {MIN_MARGIN}%). Considere subir o preço de venda.</div>}
    </div>
  );
};

export const Estoque: React.FC<Props> = ({ products, summary, inventories, onCreate, onUpdate, onEntry, onAdjust, onLoss, onConvert, onRefresh, insights, loadMovements }) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(() => new Date());
  // a hora de actualização muda sempre que chegam números novos do servidor
  useEffect(() => setUpdatedAt(new Date()), [summary, products]);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };
  const [sel, setSel] = useState<string | null>(null);
  const [mode, setMode] = useState<"entry" | "adjust" | "edit" | "moves" | "loss">("entry");
  const [moves, setMoves] = useState<StockMovementRecord[]>([]);

  // novo produto
  const [name, setName] = useState("");
  const [cost, setCost] = useState("");
  const [price, setPrice] = useState("");
  const [min, setMin] = useState("");
  const [initial, setInitial] = useState("");
  const [unit, setUnit] = useState("UN");
  const [expiry, setExpiry] = useState("");
  const [lossKind, setLossKind] = useState("VALIDADE");
  const [cvUnit, setCvUnit] = useState("LT");
  const [cvFactor, setCvFactor] = useState("");
  const [cvPrice, setCvPrice] = useState("");
  const [cvOpen, setCvOpen] = useState(false);
  // entrada / ajuste / edição
  const [qty, setQty] = useState("");
  const [uCost, setUCost] = useState("");
  const [supplier, setSupplier] = useState("");
  const [note, setNote] = useState("");
  const [newStock, setNewStock] = useState("");
  const [eName, setEName] = useState("");
  const [ePrice, setEPrice] = useState("");
  const [eCost, setECost] = useState("");
  const [eMin, setEMin] = useState("");

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const pick = async (p: ProductRecord, m: typeof mode) => {
    if (sel === p.id && mode === m) {
      setSel(null);
      return;
    }
    setSel(p.id);
    setMode(m);
    setQty("");
    setUCost(p.costPrice ? String(p.costPrice) : "");
    setSupplier("");
    setNote("");
    setExpiry("");
    setLossKind("VALIDADE");
    setCvOpen(false);
    setCvFactor("");
    setCvPrice("");
    setNewStock(String(p.stock));
    setEName(p.name);
    setEPrice(String(p.salePrice));
    setECost(String(p.costPrice ?? 0));
    setEMin(String(p.minStock ?? 0));
    if (m === "moves") setMoves(await loadMovements(p.id).catch(() => []));
  };

  const insOf = (id: string) => insights.find((x) => x.productId === id);
  const alerts = products.filter((p) => p.isActive && (p.stock < 0 || ((p.minStock ?? 0) > 0 && p.stock <= (p.minStock ?? 0))));

  return (
    <div className="bg-white border border-slate-200 rounded-2xl">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left">
        <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Package size={16} /> Produtos e Stock
        </span>
        <span className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          {alerts.length > 0 && (
            <span className="flex items-center gap-1 text-amber-700">
              <AlertTriangle size={12} /> {alerts.length}
            </span>
          )}
          {products.length} {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-4">
          {summary && (
            <div className="space-y-2">
              <div className="bg-slate-900 border-2 border-slate-700 rounded-xl p-3 text-center">
                <div className="text-[10px] font-bold text-slate-300 uppercase">Valor do stock ao custo</div>
                <div className="text-2xl font-black text-white">{kz(summary.stockValueCost)}</div>
                <div className="text-[10px] text-slate-400">stock actual (soma de quantidade × custo médio), já com as entradas, vendas e correções</div>
                <button type="button" onClick={refresh} disabled={refreshing} className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-200 bg-slate-700 rounded-lg px-3 py-1.5 disabled:opacity-50">
                  <RefreshCw size={12} className={refreshing ? "animate-spin" : ""} /> Atualizar · {updatedAt.toLocaleTimeString("pt-AO", { hour: "2-digit", minute: "2-digit" })}
                </button>
              </div>
              <div className="bg-emerald-50 border-2 border-emerald-300 rounded-xl p-3 text-center">
                <div className="text-[10px] font-bold text-emerald-700 uppercase">Lucro esperado do stock actual</div>
                <div className="text-2xl font-black text-emerald-900">{kz(summary.expectedProfit)}</div>
                <div className="text-[10px] text-emerald-700">se vender tudo ao preço de venda (custo médio {kz(summary.stockValueCost)} → {kz(summary.stockValueSale)})</div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2">
                  <div className="text-[10px] font-bold text-slate-600 uppercase">Lucro 30 dias</div>
                  <div className="text-sm font-bold text-slate-900">{kz(summary.profit30d)}</div>
                  <div className="text-[10px] text-slate-500">vendas {kz(summary.revenue30d)}</div>
                </div>
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-2">
                  <div className="text-[10px] font-bold text-rose-700 uppercase">Perdas 30 dias</div>
                  <div className="text-sm font-bold text-rose-800">{kz(summary.loss30d)}</div>
                </div>
                <div className="bg-slate-900 rounded-xl p-2">
                  <div className="text-[10px] font-bold text-slate-300 uppercase">Lucro líquido</div>
                  <div className="text-sm font-bold text-white">{kz(summary.netProfit30d)}</div>
                </div>
              </div>
              {(summary.belowCostCount > 0 || summary.lowMarginCount > 0 || summary.expiringCount > 0 || summary.stalledCount > 0) && (
                <div className="text-[11px] flex flex-wrap gap-1.5">
                  {summary.belowCostCount > 0 && <span className="bg-rose-100 text-rose-800 font-bold rounded-full px-2 py-0.5">{summary.belowCostCount} abaixo do custo</span>}
                  {summary.lowMarginCount > 0 && <span className="bg-amber-100 text-amber-800 font-bold rounded-full px-2 py-0.5">{summary.lowMarginCount} com margem baixa</span>}
                  {summary.expiringCount > 0 && <span className="bg-orange-100 text-orange-800 font-bold rounded-full px-2 py-0.5">{summary.expiringCount} a caducar</span>}
                  {summary.stalledCount > 0 && <span className="bg-slate-200 text-slate-800 font-bold rounded-full px-2 py-0.5">{summary.stalledCount} parados</span>}
                </div>
              )}
            </div>
          )}

          {(() => {
            const rows = products.filter((p) => p.isActive).map((p) => {
              const q = Math.max(p.stock, 0);
              return { p, vc: q * (p.costPrice ?? 0), vs: q * p.salePrice };
            });
            if (rows.length === 0) return null;
            const tc = rows.reduce((a, r) => a + r.vc, 0);
            const ts = rows.reduce((a, r) => a + r.vs, 0);
            return (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-900 text-white px-3 py-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase">Valor do inventário</span>
                  <span className="text-sm font-black">{kz(tc)}</span>
                </div>
                <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 px-3 py-1.5 text-[10px] font-bold text-slate-500 uppercase bg-slate-50">
                  <span>Produto</span><span className="text-right">Ao custo</span><span className="text-right">À venda</span>
                </div>
                {rows.map(({ p, vc, vs }) => (
                  <div key={p.id} className="grid grid-cols-[1fr_auto_auto] gap-x-3 px-3 py-1.5 text-xs border-t border-slate-100 items-center">
                    <span className="text-slate-800">
                      {p.name}
                      <span className="block text-[10px] text-slate-500">{fmtQty(p.stock, p.unit)} × {kz(p.costPrice ?? 0)}</span>
                    </span>
                    <span className="text-right font-semibold text-slate-900">{kz(vc)}</span>
                    <span className="text-right text-slate-600">{kz(vs)}</span>
                  </div>
                ))}
                <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 px-3 py-2 text-xs border-t-2 border-slate-300 bg-slate-50 font-black">
                  <span>TOTAL</span><span className="text-right">{kz(tc)}</span><span className="text-right text-emerald-700">{kz(ts)}</span>
                </div>
              </div>
            );
          })()}

          {alerts.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 space-y-0.5">
              <div className="font-bold flex items-center gap-1">
                <AlertTriangle size={13} /> A precisar de atenção
              </div>
              {alerts.map((p) => (
                <div key={p.id}>
                  {p.name}: <strong>{p.stock < 0 ? `stock NEGATIVO (${fmtQty(p.stock, p.unit)})` : `stock ${fmtQty(p.stock, p.unit)} (mínimo ${p.minStock})`}</strong>
                </div>
              ))}
            </div>
          )}

          {products.length === 0 && <p className="text-xs text-slate-500">Ainda não há produtos. Crie o primeiro abaixo.</p>}
          {products.map((p) => (
            <div key={p.id} className={`border rounded-xl p-3 space-y-2 ${p.isActive ? "border-slate-200" : "border-slate-200 bg-slate-50 opacity-70"}`}>
              <div className="flex justify-between items-start gap-2">
                <div>
                  <div className="font-bold text-sm text-slate-900">
                    {p.name}{" "}
                    <span className={`align-middle text-[10px] font-black rounded px-1.5 py-0.5 ${isDecimalUnit(p.unit) ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-700"}`}>{(UNIT_SHORT[p.unit] ?? "un").toUpperCase()}</span>{" "}
                    {!p.isActive && <span className="text-[10px] text-rose-600">(desactivado)</span>}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    custo médio {kz(p.costPrice ?? 0)}
                    {p.lastCost != null && p.lastCost !== p.costPrice ? ` (último ${kz(p.lastCost)})` : ""} · venda {kz(p.salePrice)}/{UNIT_SHORT[p.unit] ?? "un"} · mín. {p.minStock ?? 0}
                  </div>
                </div>
                <div className={`text-right text-lg font-black ${p.stock < 0 ? "text-rose-600" : "text-slate-900"}`}>
                  {p.stock.toLocaleString("pt-AO", { maximumFractionDigits: 3 })}
                  <span className="block text-[10px] font-bold text-slate-500">{UNIT_SHORT[p.unit] ?? "un"}</span>
                </div>
              </div>
              <ProfitBox cost={p.costPrice ?? 0} sale={p.salePrice} unit={p.unit} stock={p.stock} />
              {(() => {
                const x = insOf(p.id);
                if (!x) return null;
                return (
                  <div className="text-[11px] text-slate-600 space-y-0.5">
                    <div>
                      ⏱ {x.avgDaysToSell !== null ? <>Demora em média <strong>{x.avgDaysToSell.toLocaleString("pt-AO")} dias</strong> a vender cada entrada</> : "Ainda sem entradas totalmente vendidas"}
                      {x.daysOfStock !== null && <> · stock para ~<strong>{x.daysOfStock} dias</strong> ({x.dailyRate.toLocaleString("pt-AO")} {UNIT_SHORT[p.unit] ?? "un"}/dia)</>}
                    </div>
                    {x.stalled && <div className="font-bold text-slate-800">🐢 Parado: {x.lastSaleAt ? `sem vendas há ${x.idleDays} dias` : `nunca vendeu (há ${x.idleDays} dias em stock)`}</div>}
                    {x.nextExpiry && (
                      <div className={x.expiring ? "font-bold text-orange-700" : ""}>
                        📅 Validade mais próxima: {new Date(x.nextExpiry + "T00:00:00").toLocaleDateString("pt-AO")}
                        {x.daysToExpiry !== null && (x.daysToExpiry < 0 ? ` (caducado há ${-x.daysToExpiry} dias!)` : ` (em ${x.daysToExpiry} dias)`)}
                      </div>
                    )}
                  </div>
                );
              })()}
              <div className="flex flex-wrap gap-3 text-xs font-bold text-brand-700">
                <button type="button" onClick={() => pick(p, "entry")}>+ Entrada</button>
                <button type="button" onClick={() => pick(p, "loss")} className="text-rose-700">Perda</button>
                <button type="button" onClick={() => pick(p, "adjust")}>Corrigir stock</button>
                <button type="button" onClick={() => pick(p, "edit")}>Editar</button>
                <button type="button" onClick={() => pick(p, "moves")}>Histórico</button>
              </div>

              {sel === p.id && mode === "entry" && (
                <form onSubmit={(e) => { e.preventDefault(); run(async () => { await onEntry(p.id, { quantity: Number(qty.replace(",", ".")), unitCost: uCost, supplier, note, expiryDate: expiry || undefined }); setSel(null); }); }} className="grid grid-cols-2 gap-2">
                  <input required className={inp} type="number" min={isDecimalUnit(p.unit) ? "0.001" : "1"} step={isDecimalUnit(p.unit) ? "0.001" : "1"} inputMode="decimal" placeholder={`Quantidade (${UNIT_SHORT[p.unit] ?? "un"})`} value={qty} onChange={(e) => setQty(e.target.value)} />
                  <input className={inp} type="number" min="0" step="0.01" inputMode="decimal" placeholder={`Preço de compra por ${UNIT_SHORT[p.unit] ?? "un"}`} value={uCost} onChange={(e) => setUCost(e.target.value)} />
                  <input className={inp} placeholder="Fornecedor" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
                  <input className={inp} placeholder="Nota (fatura nº…)" value={note} onChange={(e) => setNote(e.target.value)} />
                  <label className="col-span-2 text-[11px] font-semibold text-slate-600">
                    Validade (opcional)
                    <input className={inp + " mt-1"} type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
                  </label>
                  {Number(qty) > 0 && Number(uCost) >= 0 && uCost !== "" && (
                    <div className="col-span-2 text-[11px] text-slate-600">
                      Novo custo médio: <strong>{kz(Math.max(p.stock, 0) > 0 ? (Math.max(p.stock, 0) * (p.costPrice ?? 0) + Number(qty) * Number(uCost)) / (Math.max(p.stock, 0) + Number(qty)) : Number(uCost))}</strong>
                    </div>
                  )}
                  <button type="submit" disabled={busy} className="col-span-2 bg-slate-900 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">Registar entrada</button>
                </form>
              )}
              {sel === p.id && mode === "loss" && (
                <form onSubmit={(e) => { e.preventDefault(); run(async () => { await onLoss(p.id, { quantity: Number(qty.replace(",", ".")), kind: lossKind, note }); setSel(null); }); }} className="grid grid-cols-2 gap-2">
                  <input required className={inp} type="number" min={isDecimalUnit(p.unit) ? "0.001" : "1"} step={isDecimalUnit(p.unit) ? "0.001" : "1"} inputMode="decimal" placeholder={`Quantidade perdida (${UNIT_SHORT[p.unit] ?? "un"})`} value={qty} onChange={(e) => setQty(e.target.value)} />
                  <select className={inp} value={lossKind} onChange={(e) => setLossKind(e.target.value)}>
                    {LOSS_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                  <input className={inp + " col-span-2"} placeholder={lossKind === "OUTRO" ? "O que aconteceu? (obrigatório)" : "Nota (opcional)"} value={note} onChange={(e) => setNote(e.target.value)} />
                  {Number(qty) > 0 && <div className="col-span-2 text-[11px] text-rose-700 font-semibold">Perda estimada: {kz(Number(qty) * (p.costPrice ?? 0))} (ao custo médio)</div>}
                  <button type="submit" disabled={busy} className="col-span-2 bg-rose-600 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">Registar perda</button>
                </form>
              )}
              {sel === p.id && mode === "adjust" && (
                <form onSubmit={(e) => { e.preventDefault(); run(async () => { await onAdjust(p.id, Number(newStock.replace(",", ".")), note); setSel(null); }); }} className="grid grid-cols-2 gap-2">
                  <input required className={inp} type="number" step={isDecimalUnit(p.unit) ? "0.001" : "1"} inputMode="decimal" placeholder="Stock certo" value={newStock} onChange={(e) => setNewStock(e.target.value)} />
                  <input required className={inp} placeholder="Motivo" value={note} onChange={(e) => setNote(e.target.value)} />
                  <button type="submit" disabled={busy} className="col-span-2 bg-slate-900 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">Corrigir stock</button>
                </form>
              )}
              {sel === p.id && mode === "edit" && (
                <form onSubmit={(e) => { e.preventDefault(); run(async () => { await onUpdate(p.id, { name: eName, salePrice: ePrice, costPrice: eCost, minStock: eMin }); setSel(null); }); }} className="grid grid-cols-2 gap-2">
                  <input required className={inp + " col-span-2"} value={eName} onChange={(e) => setEName(e.target.value)} />
                  <div className="col-span-2"><ProfitBox cost={Number(eCost) || 0} sale={Number(ePrice) || 0} unit={p.unit} /></div>
                  <input required className={inp} type="number" min="1" step="0.01" inputMode="decimal" placeholder="Preço de venda" value={ePrice} onChange={(e) => setEPrice(e.target.value)} />
                  <input className={inp} type="number" min="0" step="0.01" inputMode="decimal" placeholder="Preço de compra" value={eCost} onChange={(e) => setECost(e.target.value)} />
                  <input className={inp} type="number" min="0" step={isDecimalUnit(p.unit) ? "0.001" : "1"} inputMode="decimal" placeholder="Stock mínimo" value={eMin} onChange={(e) => setEMin(e.target.value)} />
                  <button type="button" disabled={busy} onClick={() => run(async () => { await onUpdate(p.id, { isActive: !p.isActive }); setSel(null); })} className={`text-xs font-bold rounded-xl ${p.isActive ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"}`}>
                    {p.isActive ? "Desactivar" : "Reactivar"}
                  </button>
                  <button type="submit" disabled={busy} className="col-span-2 bg-slate-900 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">Guardar</button>
                </form>
              )}
              {sel === p.id && mode === "edit" && (
                <div className="border border-slate-200 rounded-xl p-2.5 space-y-2 bg-slate-50">
                  <button type="button" onClick={() => setCvOpen((v) => !v)} className="w-full text-left text-xs font-bold text-slate-700">
                    {cvOpen ? "▾" : "▸"} Mudar a unidade (ex.: garrafas → litros)
                  </button>
                  {cvOpen && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!window.confirm(`Converter "${p.name}" de ${UNIT_SHORT[p.unit] ?? "un"} para ${UNIT_SHORT[cvUnit]}? O stock, o custo e o stock mínimo serão recalculados.`)) return;
                        run(async () => { await onConvert(p.id, { unit: cvUnit, factor: cvFactor, salePrice: cvPrice }); setSel(null); });
                      }}
                      className="grid grid-cols-2 gap-2"
                    >
                      <select className={inp} value={cvUnit} onChange={(e) => setCvUnit(e.target.value)}>
                        {UNIT_ORDER.filter((u) => u !== p.unit).map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}
                      </select>
                      <input required className={inp} type="number" min="0.001" step="0.001" inputMode="decimal" placeholder={`1 ${UNIT_SHORT[p.unit] ?? "un"} = quantos ${UNIT_SHORT[cvUnit]}?`} value={cvFactor} onChange={(e) => setCvFactor(e.target.value)} />
                      <input required className={inp + " col-span-2"} type="number" min="1" step="0.01" inputMode="decimal" placeholder={`Novo preço de venda por ${UNIT_SHORT[cvUnit]}`} value={cvPrice} onChange={(e) => setCvPrice(e.target.value)} />
                      {Number(cvFactor) > 0 && (
                        <div className="col-span-2 text-[11px] text-slate-700 space-y-0.5">
                          <div>Stock: {fmtQty(p.stock, p.unit)} → <strong>{fmtQty(Math.round(p.stock * Number(cvFactor) * 1000) / 1000, cvUnit)}</strong></div>
                          <div>Custo: {kz(p.costPrice ?? 0)}/{UNIT_SHORT[p.unit] ?? "un"} → <strong>{kz((p.costPrice ?? 0) / Number(cvFactor))}/{UNIT_SHORT[cvUnit]}</strong></div>
                          {Number(cvPrice) > 0 && <ProfitBox cost={(p.costPrice ?? 0) / Number(cvFactor)} sale={Number(cvPrice)} unit={cvUnit} />}
                        </div>
                      )}
                      <button type="submit" disabled={busy} className="col-span-2 bg-slate-900 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">Converter unidade</button>
                    </form>
                  )}
                </div>
              )}
              {sel === p.id && mode === "moves" && (
                <div className="text-[11px] text-slate-600 space-y-0.5">
                  {moves.length === 0 && <div>Sem movimentos.</div>}
                  {moves.slice(0, 15).map((m) => (
                    <div key={m.id} className="flex justify-between gap-2">
                      <span>
                        {new Date(m.createdAt).toLocaleDateString("pt-AO")} · {MV[m.type] ?? m.type}
                        {m.userName ? ` (${m.userName})` : ""}
                        {m.supplier ? ` · ${m.supplier}` : ""}
                        {m.note ? ` · ${m.note}` : ""}
                      </span>
                      <span className="font-semibold shrink-0">
                        {m.quantity > 0 ? "+" : ""}
                        {m.quantity.toLocaleString("pt-AO", { maximumFractionDigits: 3 })} → {m.stockAfter.toLocaleString("pt-AO", { maximumFractionDigits: 3 })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          <form onSubmit={(e) => { e.preventDefault(); run(async () => { await onCreate({ name, unit, costPrice: cost, salePrice: price, minStock: min, initialStock: initial, expiryDate: expiry || undefined }); setName(""); setCost(""); setPrice(""); setMin(""); setInitial(""); setExpiry(""); }); }} className="border-t border-slate-100 pt-3 grid grid-cols-2 gap-2">
            <div className="col-span-2 text-[11px] font-bold text-slate-600 uppercase tracking-wider">Novo produto</div>
            <input required className={inp + " col-span-2"} placeholder="Nome (ex.: APOLLO BUTTER CHOCOLATE)" value={name} onChange={(e) => setName(e.target.value)} />
            <div className="col-span-2">
              <div className="text-[11px] font-semibold text-slate-600 mb-1">Vende-se por…</div>
              <div className="grid grid-cols-2 gap-2">
                {["UN", "KG"].map((u) => (
                  <button key={u} type="button" onClick={() => setUnit(u)} className={`rounded-xl border-2 py-2 text-sm font-black ${unit === u ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700"}`}>
                    {u === "UN" ? "UNIDADE" : "QUILO (KG)"}
                  </button>
                ))}
              </div>
              <select className={inp + " mt-2"} value={unit} onChange={(e) => setUnit(e.target.value)}>
                {UNIT_ORDER.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}
              </select>
            </div>
            <input className={inp} type="number" min="0" step="0.01" inputMode="decimal" placeholder={`Preço de compra por ${UNIT_SHORT[unit]}`} value={cost} onChange={(e) => setCost(e.target.value)} />
            <input required className={inp} type="number" min="1" step="0.01" inputMode="decimal" placeholder={`Preço de venda por ${UNIT_SHORT[unit]}`} value={price} onChange={(e) => setPrice(e.target.value)} />
            {Number(price) > 0 && (
              <div className="col-span-2">
                <ProfitBox cost={Number(cost) || 0} sale={Number(price)} unit={unit} />
              </div>
            )}
            <input className={inp} type="number" min="0" step={isDecimalUnit(unit) ? "0.001" : "1"} inputMode="decimal" placeholder="Stock mínimo (aviso)" value={min} onChange={(e) => setMin(e.target.value)} />
            <input className={inp} type="number" min="0" step={isDecimalUnit(unit) ? "0.001" : "1"} inputMode="decimal" placeholder={`Stock inicial (${UNIT_SHORT[unit]})`} value={initial} onChange={(e) => setInitial(e.target.value)} />
            <label className="col-span-2 text-[11px] font-semibold text-slate-600">
              Validade do stock inicial (opcional)
              <input className={inp + " mt-1"} type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
            </label>
            <button type="submit" disabled={busy} className="col-span-2 bg-slate-900 hover:bg-brand-600 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">Criar produto</button>
          </form>

          {inventories.length > 0 && (
            <div className="border-t border-slate-100 pt-3 space-y-1">
              <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">Inventários feitos</div>
              {inventories.slice(0, 5).map((i) => (
                <div key={i.id} className="text-[11px] text-slate-600 flex justify-between gap-2">
                  <span>
                    {new Date(i.createdAt).toLocaleDateString("pt-AO")} · {i.userName}
                  </span>
                  <span className={`font-semibold ${i.totalDifference < 0 ? "text-rose-600" : i.totalDifference > 0 ? "text-amber-600" : "text-emerald-600"}`}>
                    {i.totalDifference === 0 ? "sem diferenças" : `${i.totalDifference > 0 ? "+" : ""}${i.totalDifference} (${kz(i.valueDifference)})`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

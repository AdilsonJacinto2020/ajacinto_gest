import React, { useState } from "react";
import { Package, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import { InventoryRecord, ProductRecord, ProductsSummary, StockMovementRecord } from "../types";

interface Props {
  products: ProductRecord[];
  summary: ProductsSummary | null;
  inventories: InventoryRecord[];
  onCreate: (d: any) => Promise<void>;
  onUpdate: (id: string, d: any) => Promise<void>;
  onEntry: (id: string, d: any) => Promise<void>;
  onAdjust: (id: string, newStock: number, reason: string) => Promise<void>;
  loadMovements: (id: string) => Promise<StockMovementRecord[]>;
}

const kz = (n: number) => `${Math.round(n).toLocaleString("pt-AO")} Kz`;
const inp = "border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white w-full";
const MV: Record<string, string> = { ENTRADA: "Entrada", VENDA: "Venda", ANULACAO: "Anulação", AJUSTE: "Ajuste", INVENTARIO: "Inventário" };

export const Estoque: React.FC<Props> = ({ products, summary, inventories, onCreate, onUpdate, onEntry, onAdjust, loadMovements }) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [mode, setMode] = useState<"entry" | "adjust" | "edit" | "moves">("entry");
  const [moves, setMoves] = useState<StockMovementRecord[]>([]);

  // novo produto
  const [name, setName] = useState("");
  const [cost, setCost] = useState("");
  const [price, setPrice] = useState("");
  const [min, setMin] = useState("");
  const [initial, setInitial] = useState("");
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
    setNewStock(String(p.stock));
    setEName(p.name);
    setEPrice(String(p.salePrice));
    setECost(String(p.costPrice ?? 0));
    setEMin(String(p.minStock ?? 0));
    if (m === "moves") setMoves(await loadMovements(p.id).catch(() => []));
  };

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
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2">
                <div className="text-[10px] font-bold text-slate-600 uppercase">Stock ao custo</div>
                <div className="text-sm font-bold text-slate-900">{kz(summary.stockValueCost)}</div>
                <div className="text-[10px] text-slate-500">a vender: {kz(summary.stockValueSale)}</div>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2">
                <div className="text-[10px] font-bold text-emerald-700 uppercase">Lucro (30 dias)</div>
                <div className="text-sm font-bold text-emerald-900">{kz(summary.profit30d)}</div>
                <div className="text-[10px] text-emerald-700">vendas: {kz(summary.revenue30d)}</div>
              </div>
            </div>
          )}

          {alerts.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 space-y-0.5">
              <div className="font-bold flex items-center gap-1">
                <AlertTriangle size={13} /> A precisar de atenção
              </div>
              {alerts.map((p) => (
                <div key={p.id}>
                  {p.name}: <strong>{p.stock < 0 ? `stock NEGATIVO (${p.stock})` : `stock ${p.stock} (mínimo ${p.minStock})`}</strong>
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
                    {p.name} {!p.isActive && <span className="text-[10px] text-rose-600">(desactivado)</span>}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    compra {kz(p.costPrice ?? 0)} · venda {kz(p.salePrice)} · mín. {p.minStock ?? 0}
                  </div>
                </div>
                <div className={`text-right text-lg font-black ${p.stock < 0 ? "text-rose-600" : "text-slate-900"}`}>{p.stock}</div>
              </div>
              <div className="flex flex-wrap gap-3 text-xs font-bold text-brand-700">
                <button type="button" onClick={() => pick(p, "entry")}>+ Entrada</button>
                <button type="button" onClick={() => pick(p, "adjust")}>Corrigir stock</button>
                <button type="button" onClick={() => pick(p, "edit")}>Editar</button>
                <button type="button" onClick={() => pick(p, "moves")}>Histórico</button>
              </div>

              {sel === p.id && mode === "entry" && (
                <form onSubmit={(e) => { e.preventDefault(); run(async () => { await onEntry(p.id, { quantity: Number(qty), unitCost: uCost, supplier, note }); setSel(null); }); }} className="grid grid-cols-2 gap-2">
                  <input required className={inp} type="number" min="1" step="1" inputMode="numeric" placeholder="Quantidade" value={qty} onChange={(e) => setQty(e.target.value)} />
                  <input className={inp} type="number" min="0" step="0.01" inputMode="decimal" placeholder="Preço de compra" value={uCost} onChange={(e) => setUCost(e.target.value)} />
                  <input className={inp} placeholder="Fornecedor" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
                  <input className={inp} placeholder="Nota (fatura nº…)" value={note} onChange={(e) => setNote(e.target.value)} />
                  <button type="submit" disabled={busy} className="col-span-2 bg-slate-900 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">Registar entrada</button>
                </form>
              )}
              {sel === p.id && mode === "adjust" && (
                <form onSubmit={(e) => { e.preventDefault(); run(async () => { await onAdjust(p.id, Number(newStock), note); setSel(null); }); }} className="grid grid-cols-2 gap-2">
                  <input required className={inp} type="number" step="1" inputMode="numeric" placeholder="Stock certo" value={newStock} onChange={(e) => setNewStock(e.target.value)} />
                  <input required className={inp} placeholder="Motivo" value={note} onChange={(e) => setNote(e.target.value)} />
                  <button type="submit" disabled={busy} className="col-span-2 bg-slate-900 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">Corrigir stock</button>
                </form>
              )}
              {sel === p.id && mode === "edit" && (
                <form onSubmit={(e) => { e.preventDefault(); run(async () => { await onUpdate(p.id, { name: eName, salePrice: ePrice, costPrice: eCost, minStock: eMin }); setSel(null); }); }} className="grid grid-cols-2 gap-2">
                  <input required className={inp + " col-span-2"} value={eName} onChange={(e) => setEName(e.target.value)} />
                  <input required className={inp} type="number" min="1" step="0.01" inputMode="decimal" placeholder="Preço de venda" value={ePrice} onChange={(e) => setEPrice(e.target.value)} />
                  <input className={inp} type="number" min="0" step="0.01" inputMode="decimal" placeholder="Preço de compra" value={eCost} onChange={(e) => setECost(e.target.value)} />
                  <input className={inp} type="number" min="0" step="1" inputMode="numeric" placeholder="Stock mínimo" value={eMin} onChange={(e) => setEMin(e.target.value)} />
                  <button type="button" disabled={busy} onClick={() => run(async () => { await onUpdate(p.id, { isActive: !p.isActive }); setSel(null); })} className={`text-xs font-bold rounded-xl ${p.isActive ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"}`}>
                    {p.isActive ? "Desactivar" : "Reactivar"}
                  </button>
                  <button type="submit" disabled={busy} className="col-span-2 bg-slate-900 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">Guardar</button>
                </form>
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
                        {m.quantity} → {m.stockAfter}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          <form onSubmit={(e) => { e.preventDefault(); run(async () => { await onCreate({ name, costPrice: cost, salePrice: price, minStock: min, initialStock: initial }); setName(""); setCost(""); setPrice(""); setMin(""); setInitial(""); }); }} className="border-t border-slate-100 pt-3 grid grid-cols-2 gap-2">
            <div className="col-span-2 text-[11px] font-bold text-slate-600 uppercase tracking-wider">Novo produto</div>
            <input required className={inp + " col-span-2"} placeholder="Nome (ex.: APOLLO BUTTER CHOCOLATE)" value={name} onChange={(e) => setName(e.target.value)} />
            <input className={inp} type="number" min="0" step="0.01" inputMode="decimal" placeholder="Preço de compra" value={cost} onChange={(e) => setCost(e.target.value)} />
            <input required className={inp} type="number" min="1" step="0.01" inputMode="decimal" placeholder="Preço de venda" value={price} onChange={(e) => setPrice(e.target.value)} />
            <input className={inp} type="number" min="0" step="1" inputMode="numeric" placeholder="Stock mínimo (aviso)" value={min} onChange={(e) => setMin(e.target.value)} />
            <input className={inp} type="number" min="0" step="1" inputMode="numeric" placeholder="Stock inicial" value={initial} onChange={(e) => setInitial(e.target.value)} />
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
                    {i.totalDifference === 0 ? "sem diferenças" : `${i.totalDifference > 0 ? "+" : ""}${i.totalDifference} un (${kz(i.valueDifference)})`}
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

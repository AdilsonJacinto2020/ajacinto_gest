import React, { useState } from "react";
import { ShoppingBag, Plus } from "lucide-react";
import { ProductRecord } from "../types";
import { fmtQty, isDecimalUnit, UNIT_SHORT } from "../utils/units";

interface Props {
  products: ProductRecord[];
  isAdmin: boolean;
  onAdd: (product: ProductRecord, qty?: number) => void;
}

const kz = (n: number) => `${Math.round(n).toLocaleString("pt-AO")} Kz`;

export const ProdutosVenda: React.FC<Props> = ({ products, isAdmin, onAdd }) => {
  const [q, setQ] = useState("");
  const [weights, setWeights] = useState<Record<string, string>>({});
  const list = products.filter((p) => p.isActive && p.name.toLowerCase().includes(q.trim().toLowerCase()));

  const addWeighed = (p: ProductRecord) => {
    const w = Number(String(weights[p.id] ?? "").replace(",", "."));
    if (!(w > 0)) return;
    // litros vendem-se em ml: 250 ml = 0,250 L
    onAdd(p, p.unit === "LT" ? Math.round(w) / 1000 : Math.round(w * 1000) / 1000);
    setWeights((s) => ({ ...s, [p.id]: "" }));
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
      <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
        <ShoppingBag size={16} /> Produtos
        <span className="text-[11px] font-medium text-slate-500">sem operadora, sem nº de destinatário</span>
      </div>

      {products.length === 0 ? (
        <p className="text-xs text-slate-500">
          Ainda não há produtos cadastrados.{isAdmin ? " Crie-os em “Produtos e Stock”, mais abaixo." : " Fale com o administrador."}
        </p>
      ) : (
        <>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Procurar produto…"
            className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {list.map((p) => {
              const out = p.stock <= 0;
              const low = !out && isAdmin && (p.minStock ?? 0) > 0 && p.stock <= (p.minStock ?? 0);
              const weighed = isDecimalUnit(p.unit);
              const info = (
                <span>
                  <span className="block text-sm font-semibold text-slate-900">
                    {p.name}{" "}
                    <span className={`align-middle text-[10px] font-black rounded px-1.5 py-0.5 ${weighed ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-700"}`}>
                      {(UNIT_SHORT[p.unit] ?? "un").toUpperCase()}
                    </span>
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    {kz(p.salePrice)}/{UNIT_SHORT[p.unit] ?? "un"} ·{" "}
                    <span className={out ? "text-rose-600 font-bold" : low ? "text-amber-600 font-bold" : ""}>stock {fmtQty(p.stock, p.unit)}</span>
                  </span>
                </span>
              );
              return weighed ? (
                <div key={p.id} className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
                  {info}
                  <span className="shrink-0 flex items-center gap-1">
                    <input
                      type="number"
                      min={p.unit === "LT" ? "1" : "0.001"}
                      step={p.unit === "LT" ? "1" : "0.001"}
                      inputMode="decimal"
                      placeholder={p.unit === "LT" ? "ml" : UNIT_SHORT[p.unit]}
                      value={weights[p.id] ?? ""}
                      onChange={(e) => setWeights((s) => ({ ...s, [p.id]: e.target.value }))}
                      className="w-20 border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-right bg-white"
                    />
                    <button type="button" aria-label={`Adicionar ${p.name}`} onClick={() => addWeighed(p)} className="bg-slate-900 text-white rounded-lg p-1.5 active:scale-95">
                      <Plus size={14} />
                    </button>
                  </span>
                </div>
              ) : (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onAdd(p)}
                  className="flex items-center justify-between gap-2 text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl px-3 py-2.5 active:scale-[0.98] transition-all"
                >
                  {info}
                  <span className="shrink-0 bg-slate-900 text-white rounded-lg p-1.5">
                    <Plus size={14} />
                  </span>
                </button>
              );
            })}
            {list.length === 0 && <p className="text-xs text-slate-500">Nenhum produto com esse nome.</p>}
          </div>
        </>
      )}
    </div>
  );
};

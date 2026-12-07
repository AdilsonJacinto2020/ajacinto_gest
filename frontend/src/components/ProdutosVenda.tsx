import React, { useState } from "react";
import { ShoppingBag, Plus } from "lucide-react";

interface Props {
  /** Produtos já vendidos antes (vêm das faturas guardadas na base de dados) */
  previous: { name: string; price: number }[];
  onAdd: (name: string, price: number, quantity: number) => void;
}

export const ProdutosVenda: React.FC<Props> = ({ previous, onAdd }) => {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("1");
  const [ok, setOk] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    const p = Math.round(Number(price.replace(",", ".")) * 100) / 100;
    const q = Math.floor(Number(qty));
    if (!n || !Number.isFinite(p) || p <= 0 || !Number.isFinite(q) || q < 1 || q > 100) return;
    onAdd(n, p, q);
    setName("");
    setPrice("");
    setQty("1");
    setOk(true);
    window.setTimeout(() => setOk(false), 2500);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
      <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
        <ShoppingBag size={16} /> Venda de produtos
        <span className="text-[11px] font-medium text-slate-500">sem operadora, sem nº de destinatário</span>
      </div>

      <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Descrição (ex.: Apollo Butter Chocolate)"
          className="sm:col-span-5 border border-slate-300 rounded-xl px-3 py-2.5 text-sm"
        />
        <input
          required
          type="number"
          min="1"
          step="0.01"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="Preço (Kz)"
          className="sm:col-span-3 border border-slate-300 rounded-xl px-3 py-2.5 text-sm"
        />
        <input
          required
          type="number"
          min="1"
          max="100"
          step="1"
          inputMode="numeric"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          placeholder="Qtd"
          className="sm:col-span-2 border border-slate-300 rounded-xl px-3 py-2.5 text-sm"
        />
        <button
          type="submit"
          className="sm:col-span-2 bg-slate-900 hover:bg-brand-600 text-white text-sm font-bold rounded-xl px-3 py-2.5 active:scale-95 transition-all"
        >
          Adicionar
        </button>
        {ok && <p className="sm:col-span-12 text-xs font-semibold text-emerald-600">✓ Adicionado à fatura</p>}
      </form>

      {previous.length > 0 && (
        <div>
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
            Já vendidos (toque para repetir)
          </div>
          <div className="flex flex-wrap gap-2">
            {previous.map((p) => (
              <button
                key={p.name + p.price}
                type="button"
                onClick={() => onAdd(p.name, p.price, 1)}
                className="flex items-center gap-1.5 text-xs bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-full px-3 py-1.5 active:scale-95"
              >
                <Plus size={12} /> {p.name} · {p.price.toLocaleString("pt-AO")} Kz
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

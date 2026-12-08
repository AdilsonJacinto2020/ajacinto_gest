import React, { useState } from "react";
import { ShoppingBag, Plus } from "lucide-react";
import { ProductRecord } from "../types";

interface Props {
  products: ProductRecord[];
  isAdmin: boolean;
  onAdd: (product: ProductRecord) => void;
}

const kz = (n: number) => `${Math.round(n).toLocaleString("pt-AO")} Kz`;

export const ProdutosVenda: React.FC<Props> = ({ products, isAdmin, onAdd }) => {
  const [q, setQ] = useState("");
  const list = products.filter((p) => p.isActive && p.name.toLowerCase().includes(q.trim().toLowerCase()));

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
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onAdd(p)}
                  className="flex items-center justify-between gap-2 text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl px-3 py-2.5 active:scale-[0.98] transition-all"
                >
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{p.name}</span>
                    <span className="block text-[11px] text-slate-500">
                      {kz(p.salePrice)} ·{" "}
                      <span className={out ? "text-rose-600 font-bold" : low ? "text-amber-600 font-bold" : ""}>
                        stock {p.stock}
                      </span>
                    </span>
                  </span>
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

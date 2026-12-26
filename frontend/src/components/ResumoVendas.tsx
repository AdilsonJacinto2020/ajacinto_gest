import React, { useState } from "react";
import { Smartphone, ShoppingBag, FileText } from "lucide-react";
import { SalesBreakdown } from "../types";

const kz = (n: number) => `${Math.round(n).toLocaleString("pt-AO")} Kz`;
const PERIODS: Array<["today" | "d7" | "d30", string]> = [["today", "Hoje"], ["d7", "7 dias"], ["d30", "30 dias"]];

/** Três blocos separados: venda de saldo, produtos da cantina e faturação. */
export const ResumoVendas: React.FC<{ data: SalesBreakdown }> = ({ data }) => {
  const [per, setPer] = useState<"today" | "d7" | "d30">("today");
  const d = data[per];
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-slate-800">Resumo de vendas</span>
        <div className="flex gap-1">
          {PERIODS.map(([k, l]) => (
            <button key={k} type="button" onClick={() => setPer(k)} className={`text-[11px] font-bold rounded-full px-2.5 py-1 ${per === k ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase text-sky-800"><Smartphone size={14} /> Venda de saldo e planos</div>
        <div className="text-xl font-black text-sky-900">{kz(d.saldo.total)}</div>
        <div className="text-[11px] text-sky-800">{d.saldo.docs} faturas com recargas/planos</div>
      </div>

      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase text-emerald-800"><ShoppingBag size={14} /> Produtos da cantina</div>
        <div className="text-xl font-black text-emerald-900">{kz(d.cantina.total)}</div>
        <div className="text-[11px] text-emerald-800">
          faturado {kz(d.cantina.invoiced)} · vendas à mão (inventário) {kz(d.cantina.manual)}
        </div>
        <div className="grid grid-cols-3 gap-2 mt-2 text-center">
          <div className="bg-white/70 rounded-lg p-1.5"><div className="text-[10px] font-bold text-slate-600">Lucro</div><div className="text-xs font-black text-slate-900">{kz(d.cantina.profit)}</div></div>
          <div className="bg-white/70 rounded-lg p-1.5"><div className="text-[10px] font-bold text-rose-700">Perdas</div><div className="text-xs font-black text-rose-800">{kz(d.cantina.losses)}</div></div>
          <div className="bg-slate-900 rounded-lg p-1.5"><div className="text-[10px] font-bold text-slate-300">Líquido</div><div className="text-xs font-black text-white">{kz(d.cantina.netProfit)}</div></div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase text-slate-700"><FileText size={14} /> Faturação</div>
        <div className="text-xl font-black text-slate-900">{kz(d.faturacao.total)}</div>
        <div className="text-[11px] text-slate-600">
          {d.faturacao.issued} faturas emitidas
          {d.faturacao.voided > 0 && <span className="text-rose-700 font-semibold"> · {d.faturacao.voided} anuladas ({kz(d.faturacao.voidedTotal)})</span>}
        </div>
      </div>
    </div>
  );
};

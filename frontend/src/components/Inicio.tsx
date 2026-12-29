import React from "react";
import { AlertTriangle, ArrowRightLeft, ClipboardCheck } from "lucide-react";
import { ClosingPreview, InventoryStatus, MoneyOverview, ProductsSummary, SalesBreakdown } from "../types";

interface Props {
  name: string;
  money: MoneyOverview | null;
  breakdown: SalesBreakdown | null;
  summary: ProductsSummary | null;
  inventoryStatus: InventoryStatus | null;
  closing: ClosingPreview | null;
  goto: (tab: "vender" | "caixa" | "stock" | "dinheiro" | "gestao") => void;
}

const kz = (n: number) => `${Math.round(n).toLocaleString("pt-AO")} Kz`;

export const Inicio: React.FC<Props> = ({ name, money, breakdown, summary, inventoryStatus, closing, goto }) => {
  const t = money?.totals;
  const today = breakdown?.today;
  const alerts: Array<{ text: string; tab: "stock" | "dinheiro"; tone: string }> = [];
  if (closing && !closing.closed) alerts.push({ text: "O fecho do dia de hoje ainda não foi feito.", tab: "dinheiro", tone: "amber" });
  if (inventoryStatus?.due) alerts.push({ text: inventoryStatus.overdue ? "Inventário de sexta em atraso." : "Hoje é dia de inventário.", tab: "stock", tone: "rose" });
  if (summary && summary.negativeCount > 0) alerts.push({ text: `${summary.negativeCount} produto(s) com stock negativo.`, tab: "stock", tone: "rose" });
  if (summary && summary.lowCount > 0) alerts.push({ text: `${summary.lowCount} produto(s) com stock baixo.`, tab: "stock", tone: "amber" });
  if (summary && summary.expiringCount > 0) alerts.push({ text: `${summary.expiringCount} produto(s) a caducar (15 dias).`, tab: "stock", tone: "orange" });
  if (summary && summary.belowCostCount > 0) alerts.push({ text: `${summary.belowCostCount} produto(s) a vender abaixo do custo.`, tab: "stock", tone: "rose" });
  if (summary && summary.stalledCount > 0) alerts.push({ text: `${summary.stalledCount} produto(s) parados há 15 dias ou mais.`, tab: "stock", tone: "slate" });

  return (
    <div className="space-y-3">
      <div>
        <div className="text-lg font-black text-slate-900">Olá, {name.split(" ")[0]} 👋</div>
        <div className="text-xs text-slate-500">{new Date().toLocaleDateString("pt-AO", { weekday: "long", day: "2-digit", month: "long" })}</div>
      </div>

      {t && (
        <button type="button" onClick={() => goto("dinheiro")} className="w-full text-left bg-slate-900 text-white rounded-2xl p-4 space-y-3 active:scale-[0.99]">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-300">O teu dinheiro (total)</div>
            <div className="text-3xl font-black">{kz(t.mine)}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-white/10 rounded-xl p-2"><div className="text-[10px] text-slate-300">🏦 Reserva</div><div className="font-black">{kz(t.reserva)}</div></div>
            <div className="bg-white/10 rounded-xl p-2"><div className="text-[10px] text-slate-300">📱 Saldo</div><div className="font-black">{kz(t.saldo)}</div></div>
            <div className="bg-white/10 rounded-xl p-2"><div className="text-[10px] text-slate-300">📍 Postos</div><div className="font-black">{kz(t.postos)}</div></div>
            <div className="bg-white/10 rounded-xl p-2"><div className="text-[10px] text-slate-300">📦 Stock (custo)</div><div className="font-black">{kz(t.stockCost)}</div></div>
          </div>
          {t.guardado > 0 && <div className="text-[11px] text-amber-300">+ {kz(t.guardado)} guardados de terceiros (não é teu)</div>}
        </button>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => goto("dinheiro")} className="bg-white border border-slate-200 rounded-2xl p-3 flex items-center gap-2 text-sm font-bold text-slate-800 active:scale-[0.98]"><ArrowRightLeft size={16} /> Mover dinheiro</button>
        <button type="button" onClick={() => goto("dinheiro")} className="bg-white border border-slate-200 rounded-2xl p-3 flex items-center gap-2 text-sm font-bold text-slate-800 active:scale-[0.98]"><ClipboardCheck size={16} /> Fecho do dia</button>
      </div>

      {today && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
          <div className="text-xs font-bold text-slate-500 uppercase">Hoje</div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-sky-50 rounded-xl p-2"><div className="text-[10px] font-bold text-sky-800">Saldo</div><div className="text-sm font-black text-sky-900">{kz(today.saldo.total)}</div></div>
            <div className="bg-emerald-50 rounded-xl p-2"><div className="text-[10px] font-bold text-emerald-800">Cantina</div><div className="text-sm font-black text-emerald-900">{kz(today.cantina.total)}</div></div>
            <div className="bg-slate-50 rounded-xl p-2"><div className="text-[10px] font-bold text-slate-600">Faturas</div><div className="text-sm font-black text-slate-900">{today.faturacao.issued}</div></div>
          </div>
          {today.cantina.total > 0 && <div className="text-[11px] text-slate-600">Lucro da cantina hoje: <strong>{kz(today.cantina.netProfit)}</strong></div>}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase"><AlertTriangle size={13} /> Avisos</div>
        {alerts.length === 0 ? (
          <div className="text-sm text-emerald-700 font-semibold">✔ Tudo em ordem.</div>
        ) : (
          alerts.map((a, i) => (
            <button key={i} type="button" onClick={() => goto(a.tab)} className={`w-full text-left text-xs rounded-xl px-3 py-2 font-semibold border ${a.tone === "rose" ? "bg-rose-50 border-rose-200 text-rose-800" : a.tone === "orange" ? "bg-orange-50 border-orange-200 text-orange-800" : a.tone === "amber" ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-slate-50 border-slate-200 text-slate-700"}`}>
              {a.text}
            </button>
          ))
        )}
      </div>
    </div>
  );
};

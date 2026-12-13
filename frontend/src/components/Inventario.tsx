import React, { useEffect, useState } from "react";
import { ClipboardCheck, ChevronDown, ChevronUp, MessageCircle } from "lucide-react";
import { InventoryResult, InventoryStatus, ProductRecord } from "../types";
import { UNIT_SHORT } from "../utils/units";

interface Props {
  status: InventoryStatus | null;
  products: ProductRecord[];
  whatsapp: string;
  open: boolean;
  onToggle: () => void;
  onSubmit: (lines: Array<{ productId: string; counted: number }>, notes: string) => Promise<InventoryResult | null>;
}

const kz = (n: number) => `${Math.round(n).toLocaleString("pt-AO")} Kz`;

/** Mensagem de resumo para enviar por WhatsApp (abre a app com o texto já escrito). */
function whatsappLink(number: string, r: InventoryResult) {
  const diffs = r.lines.filter((l) => l.difference !== 0);
  const text =
    `Inventário ${new Date(r.createdAt).toLocaleDateString("pt-AO")} por ${r.userName}\n` +
    `${r.lines.length} produtos contados. ` +
    (diffs.length === 0 ? "Sem diferenças." : `Diferença total: ${r.totalDifference} un (${kz(r.valueDifference)}).\n` + diffs.map((l) => `• ${l.productName}: esperado ${l.expected}, contado ${l.counted} (${l.difference > 0 ? "+" : ""}${l.difference})`).join("\n"));
  const n = number.length === 9 ? `244${number}` : number;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

export const Inventario: React.FC<Props> = ({ status, products, whatsapp, open, onToggle, onSubmit }) => {
  const active = products.filter((p) => p.isActive);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<InventoryResult | null>(null);

  useEffect(() => {
    if (!open) setResult(null);
  }, [open]);

  const allFilled = active.length > 0 && active.every((p) => counts[p.id] !== undefined && counts[p.id] !== "");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !allFilled) return;
    setBusy(true);
    try {
      const r = await onSubmit(active.map((p) => ({ productId: p.id, counted: Number(String(counts[p.id]).replace(",", ".")) })), notes);
      if (r) {
        setResult(r);
        setCounts({});
        setNotes("");
      }
    } finally {
      setBusy(false);
    }
  };

  const due = status?.due;
  return (
    <div className={`border rounded-2xl ${due ? "bg-amber-50 border-amber-300" : "bg-white border-slate-200"}`}>
      <button type="button" onClick={onToggle} className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left">
        <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <ClipboardCheck size={16} /> Inventário semanal
          {due && (
            <span className="text-[10px] font-black text-amber-800 bg-amber-200 px-2 py-0.5 rounded-full">
              {status?.overdue ? "EM ATRASO" : "É HOJE (SEXTA)"}
            </span>
          )}
        </span>
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-3">
          <p className="text-[11px] text-slate-600">
            {status?.lastCountAt
              ? `Último inventário: ${new Date(status.lastCountAt).toLocaleDateString("pt-AO")} por ${status.lastCountBy}.`
              : "Ainda não foi feito nenhum inventário."}{" "}
            Conte o que tem fisicamente e escreva a quantidade de cada produto.
          </p>

          {result ? (
            <div className="space-y-2">
              <div className={`rounded-xl p-3 text-sm font-bold ${result.totalDifference === 0 ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-800 border border-rose-200"}`}>
                {result.totalDifference === 0 ? "Inventário certo: sem diferenças." : `Diferença: ${result.totalDifference} unidades (${kz(result.valueDifference)})`}
              </div>
              {result.lines.filter((l) => l.difference !== 0).map((l) => (
                <div key={l.productId} className="text-xs text-slate-700 flex justify-between">
                  <span>{l.productName}</span>
                  <span className="font-semibold">
                    sistema {l.expected} · contado {l.counted} ({l.difference > 0 ? "+" : ""}
                    {l.difference})
                  </span>
                </div>
              ))}
              {whatsapp ? (
                <a href={whatsappLink(whatsapp, result)} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 bg-emerald-600 text-white text-sm font-bold rounded-xl py-2.5">
                  <MessageCircle size={16} /> Enviar resumo por WhatsApp
                </a>
              ) : (
                <p className="text-[11px] text-slate-500">Para enviar por WhatsApp, o administrador define o número em “Texto fixo das faturas”.</p>
              )}
            </div>
          ) : active.length === 0 ? (
            <p className="text-xs text-slate-500">Não há produtos para contar.</p>
          ) : (
            <form onSubmit={submit} className="space-y-2">
              {active.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2">
                  <span className="text-sm text-slate-800">{p.name} <span className="text-[10px] font-bold text-slate-500">({(UNIT_SHORT[p.unit] ?? "un")})</span></span>
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    inputMode="decimal"
                    placeholder="Contado"
                    value={counts[p.id] ?? ""}
                    onChange={(e) => setCounts((c) => ({ ...c, [p.id]: e.target.value }))}
                    className="w-28 border border-slate-300 rounded-xl px-3 py-2 text-sm text-right bg-white"
                  />
                </div>
              ))}
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Nota (opcional)" className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white" />
              <button type="submit" disabled={!allFilled || busy} className="w-full bg-slate-900 hover:bg-brand-600 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-40">
                Guardar inventário
              </button>
              {!allFilled && <p className="text-[11px] text-slate-500">Preencha todos os produtos (use 0 se não houver).</p>}
            </form>
          )}
        </div>
      )}
    </div>
  );
};

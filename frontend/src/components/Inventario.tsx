import React, { useEffect, useState } from "react";
import { ClipboardCheck, ChevronDown, ChevronUp, MessageCircle } from "lucide-react";
import { InventoryLineInput, InventoryResult, InventoryStatus, ProductRecord } from "../types";
import { UNIT_SHORT } from "../utils/units";

interface Props {
  status: InventoryStatus | null;
  products: ProductRecord[];
  whatsapp: string;
  open: boolean;
  onToggle: () => void;
  onSubmit: (lines: InventoryLineInput[], notes: string) => Promise<InventoryResult | null>;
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
  const [why, setWhy] = useState<Record<string, { reason?: string; lossKind?: string; note?: string }>>({});
  const countOf = (id: string) => Number(String(counts[id]).replace(",", "."));
  const diffOf = (p: ProductRecord) => (counts[p.id] === undefined || counts[p.id] === "" ? 0 : Math.round((countOf(p.id) - p.stock) * 1000) / 1000);
  const setW = (id: string, v: { reason?: string; lossKind?: string; note?: string }) => setWhy((w) => ({ ...w, [id]: { ...w[id], ...v } }));
  // cada falta tem de ter motivo (venda ou perda); perda "outro" pede explicação
  const missingReason = active.some((p) => {
    const d = diffOf(p);
    if (d >= 0) return false;
    const w = why[p.id];
    return !w?.reason || (w.reason === "PERDA" && w.lossKind === "OUTRO" && (w.note ?? "").trim().length < 3);
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<InventoryResult | null>(null);

  useEffect(() => {
    if (!open) setResult(null);
  }, [open]);

  const allFilled = active.length > 0 && active.every((p) => counts[p.id] !== undefined && counts[p.id] !== "") && !missingReason;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !allFilled) return;
    setBusy(true);
    try {
      const r = await onSubmit(active.map((p) => ({ productId: p.id, counted: countOf(p.id), ...(diffOf(p) !== 0 ? why[p.id] ?? {} : {}) })), notes);
      if (r) {
        setResult(r);
        setCounts({});
        setWhy({});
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
          <ClipboardCheck size={16} /> Inventário semanal <span className="text-[10px] font-semibold text-slate-500">(correção)</span>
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
            Conte o que tem fisicamente e escreva a quantidade de cada produto. Se faltar produto, diga se foi <strong>venda não registada</strong> ou <strong>perda</strong>.
          </p>

          {result ? (
            <div className="space-y-2">
              <div className={`rounded-xl p-3 text-sm font-bold ${result.totalDifference === 0 ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-800 border border-rose-200"}`}>
                {result.totalDifference === 0 ? "Inventário certo: sem diferenças." : `Diferença: ${result.totalDifference} (${kz(result.valueDifference)} ao custo)`}
              </div>
              {((result.salesValue ?? 0) > 0 || (result.lossValue ?? 0) > 0) && (
                <div className="text-xs text-slate-700">
                  {(result.salesValue ?? 0) > 0 && <div>Vendas à mão registadas: <strong>{kz(result.salesValue ?? 0)}</strong></div>}
                  {(result.lossValue ?? 0) > 0 && <div>Perdas registadas: <strong className="text-rose-700">{kz(result.lossValue ?? 0)}</strong></div>}
                </div>
              )}
              {result.lines.filter((l) => l.difference !== 0).map((l) => (
                <div key={l.productId} className="text-xs text-slate-700 flex justify-between">
                  <span>{l.productName}</span>
                  <span className="font-semibold">
                    sistema {l.expected} · contado {l.counted} ({l.difference > 0 ? "+" : ""}
                    {l.difference}) · {l.reason === "VENDA" ? "venda" : l.reason === "PERDA" ? "perda" : l.reason === "ENTRADA" ? "entrada" : "correção"}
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
              {active.map((p) => {
                const d = diffOf(p);
                const w = why[p.id] ?? {};
                return (
                <div key={p.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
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
                {d < 0 && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-2 space-y-1.5">
                    <div className="text-[11px] font-bold text-rose-800">Faltam {(-d).toLocaleString("pt-AO", { maximumFractionDigits: 3 })} {UNIT_SHORT[p.unit] ?? "un"}. O que aconteceu?</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => setW(p.id, { reason: "VENDA" })} className={`rounded-lg border-2 py-1.5 text-xs font-black ${w.reason === "VENDA" ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white text-slate-700"}`}>
                        VENDA (não registada)
                      </button>
                      <button type="button" onClick={() => setW(p.id, { reason: "PERDA", lossKind: w.lossKind ?? "ESTRAGADO" })} className={`rounded-lg border-2 py-1.5 text-xs font-black ${w.reason === "PERDA" ? "border-rose-600 bg-rose-600 text-white" : "border-slate-300 bg-white text-slate-700"}`}>
                        PERDA
                      </button>
                    </div>
                    {w.reason === "VENDA" && <div className="text-[11px] text-emerald-800">Conta como venda de {kz(-d * p.salePrice)} (preço de venda). Não mexe no caixa.</div>}
                    {w.reason === "PERDA" && (
                      <div className="grid grid-cols-2 gap-2">
                        <select value={w.lossKind ?? "ESTRAGADO"} onChange={(e) => setW(p.id, { lossKind: e.target.value })} className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white">
                          <option value="VALIDADE">Fora de validade</option>
                          <option value="ESTRAGADO">Estragado</option>
                          <option value="ROUBO">Roubo / extravio</option>
                          <option value="OUTRO">Outro</option>
                        </select>
                        <input value={w.note ?? ""} onChange={(e) => setW(p.id, { note: e.target.value })} placeholder={w.lossKind === "OUTRO" ? "O que aconteceu?" : "Nota (opcional)"} className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white" />
                      </div>
                    )}
                  </div>
                )}
                {d > 0 && (
                  <div className="rounded-xl bg-sky-50 border border-sky-200 p-2 flex items-center gap-2">
                    <span className="text-[11px] font-bold text-sky-800 shrink-0">Sobram {d.toLocaleString("pt-AO", { maximumFractionDigits: 3 })}:</span>
                    <select value={w.reason ?? "ERRO"} onChange={(e) => setW(p.id, { reason: e.target.value })} className="flex-1 border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white">
                      <option value="ERRO">Contagem anterior errada</option>
                      <option value="ENTRADA">Entrada não registada</option>
                    </select>
                  </div>
                )}
                </div>
                );
              })}
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Nota (opcional)" className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white" />
              <button type="submit" disabled={!allFilled || busy} className="w-full bg-slate-900 hover:bg-brand-600 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-40">
                Guardar inventário
              </button>
              {!allFilled && <p className="text-[11px] text-slate-500">Preencha todos os produtos (use 0 se não houver) e o motivo de cada falta.</p>}
            </form>
          )}
        </div>
      )}
    </div>
  );
};

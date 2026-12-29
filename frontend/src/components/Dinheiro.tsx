import React, { useMemo, useState } from "react";
import { ArrowRight, Plus, Landmark, ClipboardCheck } from "lucide-react";
import { ClosingPreview, ClosingRecord, MoneyEntryRecord, MoneyOverview, MoneyPlace } from "../types";

interface Props {
  overview: MoneyOverview | null;
  entries: MoneyEntryRecord[];
  closing: ClosingPreview | null;
  closings: ClosingRecord[];
  onMove: (d: { from?: string; to?: string; amount: number; note?: string; opening?: boolean }) => Promise<void>;
  onCreateAccount: (d: { kind: string; name: string; openingBalance?: number }) => Promise<void>;
  onCloseDay: (d: { counted: Record<string, number>; note: string }) => Promise<void>;
}

const kz = (n: number) => `${Math.round(n).toLocaleString("pt-AO")} Kz`;
const inp = "w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white";
const CAT: Record<string, string> = {
  TRANSFERENCIA: "Movimento",
  ENTRADA: "Entrada de fora",
  SAIDA: "Saída para fora",
  ABERTURA: "Saldo inicial",
  DEPOSITO_TERCEIRO: "Guardado (entrada)",
  DEVOLUCAO_TERCEIRO: "Guardado (devolvido)",
};
const dayLabel = (d: string) => {
  const t = new Date(d + "T12:00:00");
  return t.toLocaleDateString("pt-AO", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
};

export const Dinheiro: React.FC<Props> = ({ overview, entries, closing, closings, onMove, onCreateAccount, onCloseDay }) => {
  const [view, setView] = useState<"mover" | "diario" | "fecho">("mover");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [nKind, setNKind] = useState("POSTO");
  const [nName, setNName] = useState("");
  const [nOpen, setNOpen] = useState("");
  const [counted, setCounted] = useState<Record<string, string>>({});
  const [cNote, setCNote] = useState("");

  const places: MoneyPlace[] = useMemo(() => (overview ? [...overview.wallets, ...overview.accounts] : []), [overview]);
  const mine = places.filter((p) => p.kind !== "GUARDADO");
  const guard = places.filter((p) => p.kind === "GUARDADO");
  const reserva = places.find((p) => p.kind === "RESERVA");
  const wallet = overview?.wallets[0];
  const posto = places.find((p) => p.kind === "POSTO");

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const preset = (f?: string, t?: string) => {
    setFrom(f ?? "");
    setTo(t ?? "");
  };

  const byDay = useMemo(() => {
    const m = new Map<string, MoneyEntryRecord[]>();
    entries.forEach((e) => m.set(e.day, [...(m.get(e.day) ?? []), e]));
    return Array.from(m.entries());
  }, [entries]);

  if (!overview) return <div className="bg-white border border-slate-200 rounded-2xl p-4 text-sm text-slate-500">A carregar…</div>;

  const t = overview.totals;
  const diffTotal = closing ? closing.places.reduce((a, p) => a + (counted[p.key] !== undefined && counted[p.key] !== "" ? Number(String(counted[p.key]).replace(",", ".")) - p.balance : 0), 0) : 0;

  return (
    <div className="space-y-3">
      {/* Onde está o dinheiro */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-bold text-slate-800"><Landmark size={16} /> Onde está o teu dinheiro</span>
          <span className="text-[11px] text-slate-500">total teu</span>
        </div>
        <div className="bg-slate-900 text-white rounded-xl p-3 text-center">
          <div className="text-2xl font-black">{kz(t.mine)}</div>
          <div className="text-[10px] text-slate-300">reserva + saldo + postos + stock ao custo{t.pointsCash > 0 ? " + caixas" : ""}</div>
        </div>
        <div className="divide-y divide-slate-100 text-sm">
          {mine.map((p) => (
            <div key={p.key} className="flex items-center justify-between py-1.5">
              <span className="text-slate-700">{p.kind === "RESERVA" ? "🏦" : p.kind === "POSTO" ? "📍" : "📱"} {p.name}</span>
              <span className="font-bold text-slate-900">{kz(p.balance)}</span>
            </div>
          ))}
          <div className="flex items-center justify-between py-1.5">
            <span className="text-slate-700">📦 Stock da cantina (custo)</span>
            <span className="font-bold text-slate-900">{kz(t.stockCost)}</span>
          </div>
          {t.pointsCash > 0 && (
            <div className="flex items-center justify-between py-1.5">
              <span className="text-slate-700">💵 Caixas dos pontos</span>
              <span className="font-bold text-slate-900">{kz(t.pointsCash)}</span>
            </div>
          )}
        </div>
        {guard.length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5">
            <div className="text-[10px] font-black uppercase text-amber-800">Guardado de terceiros · não é teu</div>
            {guard.map((g) => (
              <div key={g.key} className="flex items-center justify-between text-sm">
                <span className="text-amber-900">{g.name}</span>
                <span className="font-bold text-amber-900">{kz(g.balance)}</span>
              </div>
            ))}
            <div className="text-[10px] text-amber-800 mt-1">Contigo no total: {kz(t.withMe)}</div>
          </div>
        )}
      </div>

      {/* Separadores internos */}
      <div className="grid grid-cols-3 gap-1 bg-slate-100 rounded-xl p-1">
        {([["mover", "Mover"], ["diario", "Diário"], ["fecho", "Fecho do dia"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setView(k)} className={`rounded-lg py-2 text-xs font-bold ${view === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>
            {l}
            {k === "fecho" && closing && !closing.closed && <span className="ml-1 text-rose-500">●</span>}
          </button>
        ))}
      </div>

      {view === "mover" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="text-sm font-bold text-slate-800">Mover dinheiro</div>
          <div className="flex flex-wrap gap-1.5">
            {wallet && reserva && <button type="button" onClick={() => preset(wallet.key, reserva.key)} className="text-[11px] font-bold bg-slate-100 rounded-full px-3 py-1.5">Saldo → Reserva</button>}
            {wallet && reserva && <button type="button" onClick={() => preset(reserva.key, wallet.key)} className="text-[11px] font-bold bg-slate-100 rounded-full px-3 py-1.5">Reserva → Saldo</button>}
            {wallet && posto && <button type="button" onClick={() => preset(wallet.key, posto.key)} className="text-[11px] font-bold bg-slate-100 rounded-full px-3 py-1.5">Saldo → {posto.name}</button>}
            {wallet && posto && <button type="button" onClick={() => preset(posto.key, wallet.key)} className="text-[11px] font-bold bg-slate-100 rounded-full px-3 py-1.5">{posto.name} → Saldo</button>}
            <button type="button" onClick={() => preset("", reserva?.key)} className="text-[11px] font-bold bg-emerald-100 text-emerald-800 rounded-full px-3 py-1.5">+ Entrada de fora</button>
            <button type="button" onClick={() => preset(reserva?.key, "")} className="text-[11px] font-bold bg-rose-100 text-rose-800 rounded-full px-3 py-1.5">− Despesa / saída</button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await onMove({ from: from || undefined, to: to || undefined, amount: Number(String(amount).replace(",", ".")), note });
                setAmount("");
                setNote("");
              });
            }}
            className="space-y-2"
          >
            <label className="block text-[11px] font-semibold text-slate-600">
              Sai de
              <select className={inp + " mt-1"} value={from} onChange={(e) => setFrom(e.target.value)}>
                <option value="">— de fora (entrada) —</option>
                {places.map((p) => (
                  <option key={p.key} value={p.key}>{p.name} · {kz(p.balance)}</option>
                ))}
              </select>
            </label>
            <div className="flex justify-center text-slate-400"><ArrowRight size={16} className="rotate-90" /></div>
            <label className="block text-[11px] font-semibold text-slate-600">
              Entra em
              <select className={inp + " mt-1"} value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="">— para fora (despesa/saída) —</option>
                {places.map((p) => (
                  <option key={p.key} value={p.key}>{p.name} · {kz(p.balance)}</option>
                ))}
              </select>
            </label>
            <input required className={inp} type="number" min="1" step="0.01" inputMode="decimal" placeholder="Valor (Kz)" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <input className={inp} placeholder={!from || !to ? "Nota (obrigatória): de onde veio / para que foi" : "Nota (opcional)"} value={note} onChange={(e) => setNote(e.target.value)} required={!from || !to} />
            <button type="submit" disabled={busy || (!from && !to)} className="w-full bg-slate-900 text-white text-sm font-bold rounded-xl py-3 disabled:opacity-50">Registar movimento</button>
            <p className="text-[10px] text-slate-500">O dinheiro sai de um lugar e entra no outro, e o total não muda. O total só muda quando vem de fora ou sai para fora. Dinheiro guardado de terceiros só entra/sai de fora.</p>
          </form>

          <button type="button" onClick={() => setShowNew((v) => !v)} className="w-full text-left text-xs font-bold text-slate-700">
            {showNew ? "▾" : "▸"} <Plus size={12} className="inline" /> Nova conta (posto ou dinheiro guardado)
          </button>
          {showNew && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await onCreateAccount({ kind: nKind, name: nName, openingBalance: nOpen ? Number(nOpen) : undefined });
                  setNName("");
                  setNOpen("");
                  setShowNew(false);
                });
              }}
              className="grid grid-cols-2 gap-2 bg-slate-50 rounded-xl p-2.5"
            >
              <select className={inp} value={nKind} onChange={(e) => setNKind(e.target.value)}>
                <option value="POSTO">Posto (ex.: Cabo Ledo)</option>
                <option value="GUARDADO">Dinheiro guardado</option>
              </select>
              <input required className={inp} placeholder="Nome" value={nName} onChange={(e) => setNName(e.target.value)} />
              <input className={inp + " col-span-2"} type="number" min="0" step="0.01" inputMode="decimal" placeholder="Valor que já tem (opcional)" value={nOpen} onChange={(e) => setNOpen(e.target.value)} />
              <button type="submit" disabled={busy} className="col-span-2 bg-slate-900 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">Criar conta</button>
            </form>
          )}
          {reserva && reserva.balance === 0 && (
            <div className="text-[11px] bg-sky-50 border border-sky-200 text-sky-900 rounded-xl p-2.5">
              A reserva está a zero. Para pôr o valor que já tens: use <strong>+ Entrada de fora</strong>, escolha “Reserva” e escreva “Saldo inicial” na nota.
            </div>
          )}
        </div>
      )}

      {view === "diario" && (
        <div className="space-y-3">
          {byDay.length === 0 && <div className="bg-white border border-slate-200 rounded-2xl p-4 text-sm text-slate-500">Ainda não há movimentos registados.</div>}
          {byDay.map(([day, list]) => {
            const inn = list.filter((e) => !e.fromName).reduce((a, e) => a + e.amount, 0);
            const out = list.filter((e) => !e.toName).reduce((a, e) => a + e.amount, 0);
            return (
              <div key={day} className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="bg-slate-50 px-3 py-2 flex items-center justify-between">
                  <span className="text-xs font-black text-slate-800 capitalize">{dayLabel(day)}</span>
                  <span className="text-[10px] text-slate-500">{list.length} mov.{inn > 0 ? ` · entrou ${kz(inn)}` : ""}{out > 0 ? ` · saiu ${kz(out)}` : ""}</span>
                </div>
                {list.map((e) => (
                  <div key={e.id} className="px-3 py-2 border-t border-slate-100 flex items-start justify-between gap-2">
                    <div className="text-xs">
                      <div className="font-semibold text-slate-800">{e.fromName ?? "De fora"} → {e.toName ?? "Para fora"}</div>
                      <div className="text-[10px] text-slate-500">
                        {CAT[e.category] ?? e.category} · {new Date(e.createdAt).toLocaleTimeString("pt-AO", { hour: "2-digit", minute: "2-digit" })}
                        {e.userName ? ` · ${e.userName}` : ""}
                        {e.note ? ` · ${e.note}` : ""}
                      </div>
                    </div>
                    <span className={`text-sm font-black shrink-0 ${!e.toName ? "text-rose-700" : !e.fromName ? "text-emerald-700" : "text-slate-900"}`}>{kz(e.amount)}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {view === "fecho" && closing && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800"><ClipboardCheck size={16} /> Fecho do dia · {dayLabel(closing.day)}</div>
          {closing.closed && (
            <div className="text-[11px] rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 p-2.5">
              ✔ Dia fechado por {closing.closed.userName} às {new Date(closing.closed.createdAt).toLocaleTimeString("pt-AO", { hour: "2-digit", minute: "2-digit" })}
              {closing.closed.totalDifference !== 0 ? ` · diferença ${kz(closing.closed.totalDifference)}` : " · sem diferenças"}. Pode refazer abaixo.
            </div>
          )}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-sky-50 rounded-xl p-2"><div className="text-[10px] font-bold text-sky-800">Saldo vendido</div><div className="text-xs font-black">{kz(closing.sales.saldo)}</div></div>
            <div className="bg-emerald-50 rounded-xl p-2"><div className="text-[10px] font-bold text-emerald-800">Cantina</div><div className="text-xs font-black">{kz(closing.sales.cantina)}</div></div>
            <div className="bg-slate-50 rounded-xl p-2"><div className="text-[10px] font-bold text-slate-600">Movimentos</div><div className="text-xs font-black">{closing.movements.count}</div></div>
          </div>
          <p className="text-[11px] text-slate-600">Escreva o que tem de verdade em cada lugar (o que vê na app ou conta no dinheiro). Deixe em branco o que não quer conferir.</p>
          <div className="space-y-1.5">
            {closing.places.map((p) => {
              const v = counted[p.key];
              const has = v !== undefined && v !== "";
              const d = has ? Number(String(v).replace(",", ".")) - p.balance : 0;
              return (
                <div key={p.key} className="flex items-center gap-2">
                  <div className="flex-1 text-xs">
                    <div className="font-semibold text-slate-800">{p.name}</div>
                    <div className="text-[10px] text-slate-500">sistema: {kz(p.balance)}</div>
                  </div>
                  <input type="number" min="0" step="0.01" inputMode="decimal" placeholder="Contado" value={v ?? ""} onChange={(e) => setCounted((c) => ({ ...c, [p.key]: e.target.value }))} className="w-28 border border-slate-300 rounded-xl px-2.5 py-2 text-sm text-right bg-white" />
                  <span className={`w-16 text-right text-[11px] font-black ${!has ? "text-slate-300" : d === 0 ? "text-emerald-700" : "text-rose-700"}`}>{!has ? "—" : d === 0 ? "certo" : `${d > 0 ? "+" : ""}${Math.round(d).toLocaleString("pt-AO")}`}</span>
                </div>
              );
            })}
          </div>
          {Object.values(counted).some((v) => v !== "") && (
            <div className={`text-xs font-bold text-center rounded-xl p-2 ${diffTotal === 0 ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
              {diffTotal === 0 ? "Tudo certo: sem diferenças." : `Diferença total: ${diffTotal > 0 ? "+" : ""}${kz(diffTotal)}`}
            </div>
          )}
          <input className={inp} placeholder="Nota do dia (opcional)" value={cNote} onChange={(e) => setCNote(e.target.value)} />
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const c: Record<string, number> = {};
                Object.entries(counted).forEach(([k, v]) => { if (v !== "") c[k] = Number(String(v).replace(",", ".")); });
                await onCloseDay({ counted: c, note: cNote });
                setCounted({});
                setCNote("");
              })
            }
            className="w-full bg-slate-900 text-white text-sm font-bold rounded-xl py-3 disabled:opacity-50"
          >
            {closing.closed ? "Refazer o fecho de hoje" : "Fechar o dia"}
          </button>

          {closings.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <div className="text-[11px] font-bold text-slate-500 uppercase mb-1">Dias fechados</div>
              {closings.slice(0, 10).map((c) => (
                <div key={c.id} className="flex items-center justify-between text-xs py-1">
                  <span className="capitalize text-slate-700">{dayLabel(c.day)}</span>
                  <span className={`font-bold ${c.totalDifference === 0 ? "text-emerald-700" : "text-rose-700"}`}>{c.totalDifference === 0 ? "certo" : `${c.totalDifference > 0 ? "+" : ""}${kz(c.totalDifference)}`}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

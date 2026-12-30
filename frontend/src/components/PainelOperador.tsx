import React, { useState } from "react";
import { Wallet, Clock, ChevronDown } from "lucide-react";
import { MyShift, SaleInvoiceRecord, SalePointState } from "../types";

interface Props {
  userName: string;
  point?: SalePointState;
  shift: MyShift | null;
  invoices: SaleInvoiceRecord[];
  onOpen: (pointId: string, openingCash: number) => Promise<void>;
  onClose: (pointId: string, declaredCash: number) => Promise<void>;
  onExpense: (pointId: string, amount: number, reason: string) => Promise<void>;
  onCorrect?: (invoice: SaleInvoiceRecord) => void;
}

// Luanda = UTC+1 (sem hora de verão): evita depender do Intl do navegador
const luanda = (iso: string) => new Date(new Date(iso).getTime() + 3600000).toISOString();
const dayKey = (iso: string) => luanda(iso).slice(0, 10);
const dayLabel = (k: string) => {
  const today = dayKey(new Date().toISOString());
  const yest = dayKey(new Date(Date.now() - 86400000).toISOString());
  const d = k.split("-").reverse().join("/");
  return k === today ? `Hoje · ${d}` : k === yest ? `Ontem · ${d}` : d;
};
const hhmm = (iso: string) => luanda(iso).slice(11, 16);

const kz = (n: number) => `${Math.round(n).toLocaleString("pt-AO")} Kz`;
const inp = "border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white w-full";

export const PainelOperador: React.FC<Props> = ({ userName, point, shift, invoices, onOpen, onClose, onExpense, onCorrect }) => {
  const [opening, setOpening] = useState("0");
  const [counted, setCounted] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [openInv, setOpenInv] = useState<string | null>(null);
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({});

  if (!point) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 text-sm text-slate-600">
        A sua conta ainda não tem ponto de venda. Fale com o administrador.
      </div>
    );
  }

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const todayKey = dayKey(new Date().toISOString());
  const groups: { day: string; list: SaleInvoiceRecord[] }[] = [];
  for (const inv of invoices) {
    const k = dayKey(inv.createdAtIso ?? inv.createdAt);
    let g = groups.find((x) => x.day === k);
    if (!g) groups.push((g = { day: k, list: [] }));
    g.list.push(inv);
  }
  groups.sort((x, y) => (x.day < y.day ? 1 : -1));

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs text-slate-500">Operador</div>
          <div className="font-bold text-slate-900">{userName}</div>
          <div className="text-[11px] text-slate-500">{point.name}</div>
        </div>
        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${shift ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
          {shift ? "Turno aberto" : "Turno fechado"}
        </span>
      </div>

      {!shift ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(() => onOpen(point.id, Number(opening || 0)));
          }}
          className="space-y-2"
        >
          <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">Fundo de caixa inicial (Kz)</div>
          <input className={inp} type="number" min="0" step="0.01" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} />
          <button type="submit" disabled={busy} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">
            Abrir o meu turno
          </button>
          <p className="text-[11px] text-slate-500">Só pode vender depois de abrir o turno.</p>
        </form>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-emerald-700 uppercase">
                <Wallet size={11} /> Deve ter na mão
              </div>
              <div className="text-base font-black text-emerald-900">{kz(shift.cashBalance ?? Number(point.currentCashBalance))}</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2">
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-slate-600 uppercase">
                <Clock size={11} /> Abertura
              </div>
              <div className="text-base font-black text-slate-900">{kz(shift.openingCash)}</div>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await onExpense(point.id, Number(amount), reason);
                setAmount("");
                setReason("");
              });
            }}
            className="grid grid-cols-2 gap-2"
          >
            <div className="col-span-2 text-[11px] font-bold text-slate-600 uppercase tracking-wider">Saída de caixa (despesa)</div>
            <input className={inp} type="number" min="1" step="0.01" inputMode="decimal" placeholder="Valor (Kz)" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            <input className={inp} placeholder="Motivo" value={reason} onChange={(e) => setReason(e.target.value)} required />
            <button type="submit" disabled={busy} className="col-span-2 bg-rose-50 text-rose-700 border border-rose-200 text-sm font-bold rounded-xl py-2 disabled:opacity-50">
              Registar saída
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await onClose(point.id, Number(counted));
                setCounted("");
              });
            }}
            className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3"
          >
            <div className="col-span-3 text-[11px] font-bold text-slate-600 uppercase tracking-wider">Fechar o meu turno</div>
            <input className={inp + " col-span-2"} type="number" min="0" step="0.01" inputMode="decimal" placeholder="Dinheiro contado (Kz)" value={counted} onChange={(e) => setCounted(e.target.value)} required />
            <button type="submit" disabled={busy} className="bg-slate-900 text-white text-sm font-bold rounded-xl disabled:opacity-50">
              Fechar
            </button>
          </form>
        </>
      )}

      {groups.length > 0 && (
        <div className="border-t border-slate-100 pt-3 space-y-2">
          <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">As minhas vendas por dia</div>
          {groups.map((g) => {
            const valid = g.list.filter((i) => i.status !== "ANULADA");
            const total = valid.reduce((a, i) => a + Number(i.total), 0);
            const isToday = g.day === todayKey;
            const dayOpen = openDays[g.day] ?? isToday;
            return (
              <div key={g.day} className="border border-slate-200 rounded-xl overflow-hidden">
                <button type="button" onClick={() => setOpenDays((o) => ({ ...o, [g.day]: !dayOpen }))} className="w-full flex items-center justify-between gap-2 bg-slate-50 px-3 py-2 text-left">
                  <div>
                    <div className="text-xs font-bold text-slate-800">{dayLabel(g.day)}</div>
                    <div className="text-[11px] text-slate-500">{valid.length} fatura(s)</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black text-slate-900">{kz(total)}</span>
                    <ChevronDown size={14} className={`text-slate-500 transition-transform ${dayOpen ? "rotate-180" : ""}`} />
                  </div>
                </button>
                {dayOpen && (
                  <div className="divide-y divide-slate-100">
                    {g.list.map((i) => {
                      const voided = i.status === "ANULADA";
                      const open = openInv === i.id;
                      return (
                        <div key={i.id} className={voided ? "bg-slate-50" : ""}>
                          <button type="button" onClick={() => setOpenInv(open ? null : i.id)} className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left">
                            <div className="min-w-0">
                              <div className={`text-xs font-semibold ${voided ? "text-slate-400 line-through" : "text-slate-800"}`}>{i.invoiceNumber}</div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {hhmm(i.createdAtIso ?? i.createdAt)} · {i.clientName}
                                {voided && <span className="ml-1 font-bold text-rose-600">ANULADA{i.replacedByNumber ? ` → ${i.replacedByNumber}` : ""}</span>}
                                {i.correctsNumber && <span className="ml-1 font-bold text-amber-700">corrige {i.correctsNumber}</span>}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className={`text-xs font-bold ${voided ? "text-slate-400 line-through" : ""}`}>{kz(Number(i.total))}</span>
                              <ChevronDown size={13} className={`text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
                            </div>
                          </button>
                          {open && (
                            <div className="px-3 pb-3 space-y-1">
                              {(i.items ?? []).map((it, idx) => (
                                <div key={idx} className="flex justify-between gap-2 text-[11px] text-slate-600">
                                  <span>
                                    {Number(it.quantity).toLocaleString("pt-AO")}{it.unit && it.unit !== "UN" ? ` ${it.unit.toLowerCase()}` : "×"} {it.productName}
                                    {it.recipient ? ` · ${it.recipient}` : ""}
                                  </span>
                                  <span className="font-semibold">{kz(Number(it.totalPrice))}</span>
                                </div>
                              ))}
                              {voided && i.voidReason && <div className="text-[11px] text-rose-700">Motivo: {i.voidReason}</div>}
                              {!voided && isToday && shift && onCorrect && (
                                <button type="button" onClick={() => onCorrect(i)} className="mt-1 w-full bg-amber-50 border border-amber-300 text-amber-800 text-xs font-bold rounded-xl py-2">
                                  Corrigir esta fatura
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

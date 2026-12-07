import React, { useState } from "react";
import { Landmark, ChevronDown, ChevronUp } from "lucide-react";
import { InvestmentRecord, SalePointState, WalletState } from "../types";

interface Props {
  investments: InvestmentRecord[];
  wallets: WalletState[];
  points: SalePointState[];
  onCreate: (d: { investorName: string; amount: number; monthlyRate: number; termMonths: number; startDate: string; notes: string }) => Promise<void>;
  onMovement: (id: string, type: "JUROS" | "DEVOLUCAO", amount: number, note: string) => Promise<void>;
}

const kz = (n: number) => `${Math.round(n).toLocaleString("pt-AO")} Kz`;
const today = () => new Date().toISOString().slice(0, 10);

export const Investimentos: React.FC<Props> = ({ investments, wallets, points, onCreate, onMovement }) => {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [rate, setRate] = useState("1.5");
  const [term, setTerm] = useState("12");
  const [start, setStart] = useState(today());
  const [notes, setNotes] = useState("");
  const [payId, setPayId] = useState<string | null>(null);
  const [payType, setPayType] = useState<"JUROS" | "DEVOLUCAO">("JUROS");
  const [payAmount, setPayAmount] = useState("");
  const [payNote, setPayNote] = useState("");
  const [busy, setBusy] = useState(false);

  const ativos =
    wallets.reduce((s, w) => s + Number(w.balance), 0) + points.reduce((s, p) => s + Number(p.currentCashBalance), 0);
  const passivos = investments.reduce((s, i) => s + i.outstanding, 0);
  const liquido = ativos - passivos;

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await onCreate({
        investorName: name,
        amount: Number(amount),
        monthlyRate: Number(rate),
        termMonths: Number(term),
        startDate: start,
        notes,
      });
      setName("");
      setAmount("");
      setNotes("");
    } finally {
      setBusy(false);
    }
  };

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payId || busy) return;
    setBusy(true);
    try {
      await onMovement(payId, payType, Number(payAmount), payNote);
      setPayId(null);
      setPayAmount("");
      setPayNote("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left">
        <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Landmark size={16} /> Investimentos e Património
        </span>
        <span className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          Líquido: {kz(liquido)} {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2">
              <div className="text-[10px] font-bold text-emerald-700 uppercase">Activos</div>
              <div className="text-sm font-bold text-emerald-900">{kz(ativos)}</div>
              <div className="text-[10px] text-emerald-700">carteiras + caixa</div>
            </div>
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-2">
              <div className="text-[10px] font-bold text-rose-700 uppercase">Passivos</div>
              <div className="text-sm font-bold text-rose-900">{kz(passivos)}</div>
              <div className="text-[10px] text-rose-700">a devolver</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2">
              <div className="text-[10px] font-bold text-slate-600 uppercase">Valor líquido</div>
              <div className="text-sm font-bold text-slate-900">{kz(liquido)}</div>
              <div className="text-[10px] text-slate-500">activos − passivos</div>
            </div>
          </div>

          {investments.length === 0 ? (
            <p className="text-xs text-slate-500">Ainda não há investimentos registados.</p>
          ) : (
            <div className="space-y-3">
              {investments.map((i) => (
                <div key={i.id} className="border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{i.investorName}</div>
                      <div className="text-[11px] text-slate-500">
                        Desde {i.startDate} · {i.monthlyRate}% ao mês · {i.termMonths} meses
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-slate-900">{kz(i.amount)}</div>
                      <div className="text-[11px] text-slate-500">investido</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                    <div className="bg-slate-50 rounded-lg p-1.5">
                      <div className="text-slate-500">Falta devolver</div>
                      <div className="font-bold text-slate-900">{kz(i.outstanding)}</div>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-1.5">
                      <div className="text-slate-500">Juros/mês</div>
                      <div className="font-bold text-slate-900">{kz(i.monthlyInterest)}</div>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-1.5">
                      <div className="text-slate-500">Juros pagos</div>
                      <div className="font-bold text-slate-900">{kz(i.interestPaid)}</div>
                    </div>
                  </div>
                  {i.notes && <p className="text-[11px] text-slate-500">{i.notes}</p>}

                  {i.movements.length > 0 && (
                    <div className="text-[11px] text-slate-600 space-y-0.5">
                      {i.movements.slice(0, 6).map((m) => (
                        <div key={m.id} className="flex justify-between">
                          <span>
                            {new Date(m.createdAt).toLocaleDateString("pt-AO")} · {m.type === "JUROS" ? "Juros" : "Devolução"}
                            {m.note ? ` (${m.note})` : ""}
                          </span>
                          <span className="font-semibold">{kz(Number(m.amount))}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {payId === i.id ? (
                    <form onSubmit={pay} className="grid grid-cols-2 gap-2">
                      <select
                        value={payType}
                        onChange={(e) => setPayType(e.target.value as "JUROS" | "DEVOLUCAO")}
                        className="border border-slate-300 rounded-xl px-2 py-2 text-xs bg-white"
                      >
                        <option value="JUROS">Pagar juros</option>
                        <option value="DEVOLUCAO">Devolver capital</option>
                      </select>
                      <input
                        required
                        type="number"
                        min="1"
                        step="0.01"
                        inputMode="decimal"
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        placeholder={payType === "JUROS" ? String(i.monthlyInterest) : "Valor (Kz)"}
                        className="border border-slate-300 rounded-xl px-2 py-2 text-xs"
                      />
                      <input
                        value={payNote}
                        onChange={(e) => setPayNote(e.target.value)}
                        placeholder="Nota (ex.: juros de Dezembro)"
                        className="col-span-2 border border-slate-300 rounded-xl px-2 py-2 text-xs"
                      />
                      <button type="submit" disabled={busy} className="bg-slate-900 text-white text-xs font-bold rounded-xl py-2 disabled:opacity-50">
                        Guardar pagamento
                      </button>
                      <button type="button" onClick={() => setPayId(null)} className="bg-slate-100 text-slate-700 text-xs font-bold rounded-xl py-2">
                        Cancelar
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPayId(i.id);
                        setPayType("JUROS");
                        setPayAmount(String(i.monthlyInterest || ""));
                      }}
                      className="text-xs font-bold text-brand-700"
                    >
                      + Registar pagamento ao investidor
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <form onSubmit={create} className="border-t border-slate-100 pt-3 grid grid-cols-2 gap-2">
            <div className="col-span-2 text-[11px] font-bold text-slate-600 uppercase tracking-wider">Novo investimento</div>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do investidor" className="col-span-2 border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            <input required type="number" min="1" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Valor (Kz)" className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            <input required type="number" min="0" max="100" step="0.01" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="% ao mês" className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            <input required type="number" min="1" max="120" step="1" inputMode="numeric" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Prazo (meses)" className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            <input required type="date" value={start} onChange={(e) => setStart(e.target.value)} className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notas (opcional)" className="col-span-2 border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            <button type="submit" disabled={busy} className="col-span-2 bg-slate-900 hover:bg-brand-600 text-white text-sm font-bold rounded-xl px-3 py-2.5 disabled:opacity-50">
              Registar investimento
            </button>
            <p className="col-span-2 text-[11px] text-slate-500">
              Para o dinheiro aparecer no saldo, use depois "Ajustar saldo" na carteira onde o colocou.
            </p>
          </form>
        </div>
      )}
    </div>
  );
};

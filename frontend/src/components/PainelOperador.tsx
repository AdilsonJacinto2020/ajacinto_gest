import React, { useState } from "react";
import { Wallet, Clock } from "lucide-react";
import { MyShift, SaleInvoiceRecord, SalePointState } from "../types";

interface Props {
  userName: string;
  point?: SalePointState;
  shift: MyShift | null;
  invoices: SaleInvoiceRecord[];
  onOpen: (pointId: string, openingCash: number) => Promise<void>;
  onClose: (pointId: string, declaredCash: number) => Promise<void>;
  onExpense: (pointId: string, amount: number, reason: string) => Promise<void>;
}

const kz = (n: number) => `${Math.round(n).toLocaleString("pt-AO")} Kz`;
const inp = "border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white w-full";

export const PainelOperador: React.FC<Props> = ({ userName, point, shift, invoices, onOpen, onClose, onExpense }) => {
  const [opening, setOpening] = useState("0");
  const [counted, setCounted] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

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

  const mine = invoices.filter((i) => i.status !== "ANULADA");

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

      {mine.length > 0 && (
        <div className="border-t border-slate-100 pt-3">
          <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">As minhas últimas vendas</div>
          <div className="space-y-1">
            {mine.slice(0, 8).map((i) => (
              <div key={i.id} className="flex justify-between text-xs text-slate-700">
                <span>
                  {i.invoiceNumber} · {i.clientName}
                </span>
                <span className="font-bold">{kz(Number(i.total))}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

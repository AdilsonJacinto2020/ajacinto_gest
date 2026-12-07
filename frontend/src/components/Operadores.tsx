import React, { useState } from "react";
import { Users, ChevronDown, ChevronUp } from "lucide-react";
import { AuthUser, SalePointState } from "../types";

interface Props {
  users: AuthUser[];
  points: SalePointState[];
  onCreate: (d: any) => Promise<void>;
  onUpdate: (id: string, d: any) => Promise<void>;
}

const inp = "border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white";

export const Operadores: React.FC<Props> = ({ users, points, onCreate, onUpdate }) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [pointId, setPointId] = useState("");
  const [saldo, setSaldo] = useState(true);
  const [prod, setProd] = useState(false);

  const [ePoint, setEPoint] = useState("");
  const [eSaldo, setESaldo] = useState(true);
  const [eProd, setEProd] = useState(false);
  const [ePass, setEPass] = useState("");

  const ops = users.filter((u) => u.role !== "ADMIN");

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await onCreate({ name, username, password, phone, salePointId: pointId || points[0]?.id, canSellBalance: saldo, canSellProducts: prod });
      setName("");
      setUsername("");
      setPassword("");
      setPhone("");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (u: AuthUser) => {
    setEdit(u.id);
    setEPoint(u.salePointId || "");
    setESaldo(u.canSellBalance);
    setEProd(u.canSellProducts);
    setEPass("");
  };

  const save = async (u: AuthUser, extra: any = {}) => {
    if (busy) return;
    setBusy(true);
    try {
      await onUpdate(u.id, { salePointId: ePoint, canSellBalance: eSaldo, canSellProducts: eProd, ...(ePass ? { newPassword: ePass } : {}), ...extra });
      setEdit(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left">
        <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Users size={16} /> Operadores
        </span>
        <span className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          {ops.length} {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3">
          {ops.length === 0 && <p className="text-xs text-slate-500">Ainda não há operadores. Crie o primeiro abaixo.</p>}
          {ops.map((u) => (
            <div key={u.id} className={`border rounded-xl p-3 space-y-2 ${u.isActive ? "border-slate-200" : "border-rose-200 bg-rose-50"}`}>
              <div className="flex justify-between items-start gap-2">
                <div>
                  <div className="font-bold text-sm text-slate-900">
                    {u.name} <span className="text-[11px] font-normal text-slate-500">@{u.username}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {u.salePointName || "sem ponto"} · {[u.canSellBalance && "Saldo", u.canSellProducts && "Produtos"].filter(Boolean).join(" + ") || "nada"}
                    {!u.isActive && " · DESACTIVADO"}
                  </div>
                </div>
                <button type="button" onClick={() => (edit === u.id ? setEdit(null) : startEdit(u))} className="text-xs font-bold text-brand-700">
                  {edit === u.id ? "Fechar" : "Editar"}
                </button>
              </div>
              {edit === u.id && (
                <div className="space-y-2">
                  <select className={inp + " w-full"} value={ePoint} onChange={(e) => setEPoint(e.target.value)}>
                    {points.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={eSaldo} onChange={(e) => setESaldo(e.target.checked)} /> Vende saldo (recargas e planos)
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={eProd} onChange={(e) => setEProd(e.target.checked)} /> Vende produtos (cantina)
                  </label>
                  <input className={inp + " w-full"} type="password" placeholder="Nova senha (deixe vazio para manter)" value={ePass} onChange={(e) => setEPass(e.target.value)} />
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" disabled={busy} onClick={() => save(u)} className="bg-slate-900 text-white text-xs font-bold rounded-xl py-2.5 disabled:opacity-50">
                      Guardar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => save(u, { isActive: !u.isActive })}
                      className={`text-xs font-bold rounded-xl py-2.5 disabled:opacity-50 ${u.isActive ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"}`}
                    >
                      {u.isActive ? "Desactivar" : "Reactivar"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          <form onSubmit={create} className="border-t border-slate-100 pt-3 space-y-2">
            <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">Novo operador</div>
            <input required className={inp + " w-full"} placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} />
            <div className="grid grid-cols-2 gap-2">
              <input required className={inp} placeholder="Utilizador" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} />
              <input required className={inp} type="password" placeholder="Senha (6+)" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <input className={inp + " w-full"} placeholder="Telefone (opcional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <select className={inp + " w-full"} value={pointId || points[0]?.id || ""} onChange={(e) => setPointId(e.target.value)}>
              {points.map((p) => (
                <option key={p.id} value={p.id}>
                  Ponto: {p.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={saldo} onChange={(e) => setSaldo(e.target.checked)} /> Vende saldo (recargas e planos)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={prod} onChange={(e) => setProd(e.target.checked)} /> Vende produtos (cantina)
            </label>
            <button type="submit" disabled={busy} className="w-full bg-slate-900 hover:bg-brand-600 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">
              Criar operador
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

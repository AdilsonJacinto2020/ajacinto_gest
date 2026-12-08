import React, { useEffect, useState } from "react";
import { FileText, ChevronDown, ChevronUp } from "lucide-react";

interface Props {
  footer: string;
  whatsapp: string;
  onSave: (footer: string, whatsapp: string) => Promise<void>;
}

export const DefinicoesFatura: React.FC<Props> = ({ footer, whatsapp, onSave }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(footer);
  const [wa, setWa] = useState(whatsapp);
  const [busy, setBusy] = useState(false);

  useEffect(() => setText(footer), [footer]);
  useEffect(() => setWa(whatsapp), [whatsapp]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await onSave(text, wa);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left">
        <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <FileText size={16} /> Texto fixo das faturas e WhatsApp
        </span>
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {open && (
        <form onSubmit={save} className="px-4 pb-4 space-y-2">
          <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">Texto fixo (IBAN e outras informações)</div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={600}
            rows={4}
            placeholder={"Ex.:\nIBAN: AO06 0000 0000 0000 0000 0000 0\nBanco: ..."}
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
          />
          <p className="text-[11px] text-slate-500">Aparece em todas as faturas novas (talão e PDF).</p>
          <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider pt-1">WhatsApp para receber o inventário</div>
          <input
            value={wa}
            onChange={(e) => setWa(e.target.value)}
            inputMode="tel"
            placeholder="Ex.: 923456789"
            className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300"
          />
          <button type="submit" disabled={busy} className="w-full bg-slate-900 hover:bg-brand-600 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">
            Guardar
          </button>
        </form>
      )}
    </div>
  );
};

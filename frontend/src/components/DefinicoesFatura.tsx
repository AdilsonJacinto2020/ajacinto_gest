import React, { useEffect, useState } from "react";
import { FileText, ChevronDown, ChevronUp } from "lucide-react";

interface Props {
  footer: string;
  onSave: (text: string) => Promise<void>;
}

export const DefinicoesFatura: React.FC<Props> = ({ footer, onSave }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(footer);
  const [busy, setBusy] = useState(false);

  useEffect(() => setText(footer), [footer]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await onSave(text);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left">
        <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <FileText size={16} /> Texto fixo das faturas (IBAN e outras informações)
        </span>
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {open && (
        <form onSubmit={save} className="px-4 pb-4 space-y-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={600}
            rows={4}
            placeholder={"Ex.:\nIBAN: AO06 0000 0000 0000 0000 0000 0\nBanco: ..."}
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
          />
          <p className="text-[11px] text-slate-500">Aparece em todas as faturas novas (talão e PDF). Pode mudar quando quiser.</p>
          <button type="submit" disabled={busy} className="w-full bg-slate-900 hover:bg-brand-600 text-white text-sm font-bold rounded-xl py-2.5 disabled:opacity-50">
            Guardar texto
          </button>
        </form>
      )}
    </div>
  );
};

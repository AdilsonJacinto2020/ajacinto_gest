import React, { useState } from "react";
import { LogIn } from "lucide-react";
import { api, setToken, API_BASE } from "../api";
import { AuthUser } from "../types";

interface Props {
  needsSetup: boolean;
  setupKeyRequired: boolean;
  onLoggedIn: (u: AuthUser) => void;
}

export const Login: React.FC<Props> = ({ needsSetup, setupKeyRequired, onLoggedIn }) => {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [setupKey, setSetupKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [recover, setRecover] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await api<{ token: string; user: AuthUser }>(needsSetup ? "/auth/setup" : recover ? "/auth/recover" : "/auth/login", {
        body: needsSetup ? { name, username, password, setupKey } : recover ? { username, newPassword: password, key: setupKey } : { username, password },
      });
      setToken(r.token);
      onLoggedIn(r.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro inesperado.");
    } finally {
      setBusy(false);
    }
  };

  const input = "w-full border border-slate-300 rounded-xl px-3 py-3 text-sm bg-white";

  return (
    <main className="min-h-screen flex items-center justify-center px-4 bg-slate-50">
      <form onSubmit={submit} className="w-full max-w-sm bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-3">
        <img src="/logo.png" alt="ADIJACINTO" className="h-12 mx-auto object-contain" />
        <h1 className="text-center font-bold text-slate-800">{needsSetup ? "Primeira configuração" : recover ? "Recuperar acesso" : "Entrar"}</h1>
        {recover && !needsSetup && (
          <p className="text-xs text-slate-500 text-center">
            Escreva o seu utilizador de administrador, uma senha nova e a chave do servidor (ADMIN_SETUP_KEY na Vercel).
          </p>
        )}
        {needsSetup && (
          <p className="text-xs text-slate-500 text-center">
            Crie a conta do administrador. Depois cria os operadores dentro do sistema.
          </p>
        )}
        {needsSetup && (
          <input className={input} placeholder="O seu nome" value={name} onChange={(e) => setName(e.target.value)} required />
        )}
        <input
          className={input}
          placeholder="Utilizador"
          autoCapitalize="none"
          autoCorrect="off"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <input
          className={input}
          type="password"
          placeholder={needsSetup || recover ? "Senha nova (mínimo 6 caracteres)" : "Senha"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {needsSetup && setupKeyRequired && (
          <input
            className={input}
            type="password"
            placeholder="Chave de configuração (ADMIN_SETUP_KEY)"
            value={setupKey}
            onChange={(e) => setSetupKey(e.target.value)}
            required
          />
        )}
        {recover && !needsSetup && (
          <input className={input} type="password" placeholder="Chave do servidor" value={setupKey} onChange={(e) => setSetupKey(e.target.value)} required />
        )}
        {needsSetup && !setupKeyRequired && (
          <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-2">
            Aviso: o servidor não tem ADMIN_SETUP_KEY definida. Crie a conta já, antes que outra pessoa abra esta página.
          </p>
        )}
        {error && <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl p-2">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-brand-600 text-white text-sm font-bold rounded-xl py-3 disabled:opacity-50"
        >
          <LogIn size={16} /> {needsSetup ? "Criar administrador" : recover ? "Definir nova senha e entrar" : "Entrar"}
        </button>
        {!needsSetup && (
          <button type="button" onClick={() => { setRecover((v) => !v); setError(""); }} className="w-full text-xs font-semibold text-slate-500 underline">
            {recover ? "Voltar a entrar" : "Esqueci a senha (administrador)"}
          </button>
        )}
        <p className="text-[10px] text-slate-400 text-center break-all">Servidor: {API_BASE}</p>
      </form>
    </main>
  );
};

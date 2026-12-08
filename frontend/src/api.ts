// Ligação ao servidor (que guarda tudo na base de dados).
// O endereço vem da variável VITE_API_URL, definida na Vercel no projecto do frontend.
const configured = ((import.meta as any).env?.VITE_API_URL as string | undefined) || "";
const isLocal = typeof window !== "undefined" && ["localhost", "127.0.0.1"].includes(window.location.hostname);
export const API_BASE = (
  configured || (isLocal ? "http://localhost:4000" : "https://ajacinto-gest.vercel.app")
).replace(/\/+$/, "");

export class ApiError extends Error {
  code?: string;
}

// Sessão (login). O token fica guardado só para não ter de entrar de cada vez que abre a página.
const TOKEN_KEY = "ajg_token";
let memToken: string | null = null;
export const getToken = (): string | null => {
  try {
    return memToken ?? localStorage.getItem(TOKEN_KEY);
  } catch {
    return memToken;
  }
};
export const setToken = (t: string | null) => {
  memToken = t;
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* sem armazenamento: a sessão dura até fechar a página */
  }
};

interface ApiOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

/**
 * Chama o servidor e devolve o JSON. Se o servidor não responder ou recusar o pedido,
 * lança um erro com a mensagem a mostrar ao utilizador. Nunca finge que gravou.
 */
export async function api<T = any>(path: string, opts: ApiOptions = {}): Promise<T> {
  const hasBody = opts.body !== undefined;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: opts.method ?? (hasBody ? "POST" : "GET"),
      // Só envia Content-Type quando há corpo (evita pedidos extra de verificação nos GET)
      headers: {
        ...(hasBody ? { "Content-Type": "application/json" } : {}),
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
        ...(opts.headers || {}),
      },
      body: hasBody ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
  } catch {
    throw new ApiError("Sem ligação ao servidor. Nada foi guardado.");
  } finally {
    clearTimeout(timer);
  }

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* resposta sem corpo */
  }

  if (res.status === 401 && !path.startsWith("/auth/login") && !path.startsWith("/auth/setup")) {
    // Sessão acabou ou a conta foi desactivada: volta ao ecrã de entrada
    setToken(null);
    window.dispatchEvent(new Event("auth-expired"));
  }

  if (!res.ok) {
    const m = data?.message;
    const err = new ApiError(Array.isArray(m) ? m.join(" ") : m || `O servidor recusou o pedido (erro ${res.status}).`);
    if (typeof data?.code === "string") err.code = data.code;
    throw err;
  }
  return data as T;
}

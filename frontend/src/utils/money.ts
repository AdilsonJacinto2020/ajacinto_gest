/**
 * Formato de dinheiro único do sistema: 9.000,00
 * (ponto nos milhares, vírgula nos decimais, sempre 2 casas).
 * Não depende do Intl do telemóvel, por isso sai igual em todo o lado, no talão e no PDF.
 */
export const fm = (v: unknown): string => {
  let n = Number(v);
  if (!Number.isFinite(n)) n = 0;
  n = Math.round(n * 100) / 100;
  const neg = n < 0;
  const [int, dec] = Math.abs(n).toFixed(2).split(".");
  const withDots = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${neg ? "-" : ""}${withDots},${dec}`;
};

/** 9.000,00 Kz */
export const kz = (v: unknown): string => `${fm(v)} Kz`;

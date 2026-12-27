/** Unidades de venda. KG e LT aceitam decimais (ex.: 0,750 kg). */
export const UNIT_LABEL: Record<string, string> = { UN: "Unidade", KG: "Quilo (kg)", LT: "Litro", CX: "Caixa", SC: "Saco" };
export const UNIT_SHORT: Record<string, string> = { UN: "un", KG: "kg", LT: "L", CX: "cx", SC: "sc" };
export const isDecimalUnit = (u?: string | null) => u === "KG" || u === "LT";
export const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** "0,75 kg", "3 un" */
export const fmtQty = (q: number, unit?: string | null) =>
  unit === "LT" && q > 0 && q < 1
    ? `${round3(q * 1000).toLocaleString("pt-AO", { maximumFractionDigits: 0 })} ml`
    :   `${round3(q).toLocaleString("pt-AO", { maximumFractionDigits: 3 })}${unit ? " " + (UNIT_SHORT[unit] ?? "un") : ""}`;

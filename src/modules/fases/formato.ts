/** Temperaturas e balanço precisam de mais algarismos que o padrão de 3 da ficha. */
export const fmtT = (v: number) => Math.round(v).toLocaleString('pt-BR', { useGrouping: false })
export const fmt2 = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })

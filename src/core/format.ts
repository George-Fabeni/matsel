const nf = new Intl.NumberFormat('pt-BR', { maximumSignificantDigits: 3 })

export function fmt(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–'
  const a = Math.abs(v)
  if (a !== 0 && (a >= 1e6 || a < 1e-3)) {
    const [m, e] = v.toExponential(2).split('e')
    return `${m.replace('.', ',')}·10${superscript(Number(e))}`
  }
  return nf.format(v)
}

export function fmtRange(r: [number, number] | null | undefined): string {
  if (!r) return '–'
  if (r[0] === r[1]) return fmt(r[0])
  return `${fmt(r[0])} – ${fmt(r[1])}`
}

const sup: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }
export const superscript = (n: number) => String(n).split('').map((c) => sup[c] ?? c).join('')

export const uid = () => Math.random().toString(36).slice(2, 10)

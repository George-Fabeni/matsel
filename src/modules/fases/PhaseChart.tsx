import { useMemo, useRef, useState } from 'react'
import { scaleLinear } from 'd3-scale'
import { line } from 'd3-shape'
import { fmt } from '../../core/format'
import type { StepResult } from '../../core/fases/api'
import { fmtT } from './formato'

const W = 860, ML = 52, MR = 18
const H1 = 230, H2 = 190
// Matrizes e líquido têm cor fixa; as demais fases usam outra sequência, no painel de baixo.
const PRINCIPAIS: Record<string, string> = { LIQUID: '#f47230', AUSTENITA: '#257de0', AL_CFC: '#257de0', FERRITA: '#00b894' }
const MENORES = ['#6a4ce2', '#f2a600', '#ee7fac', '#008a17', '#ec4647']
const CINZA = '#7b8494'

interface Serie { id: string; nome: string; cor: string; tracejada?: boolean; v: number[] }

function seriesDe(r: StepResult): { principais: Serie[]; menores: Serie[]; outras: string[] } {
  const valor = (fase: string) => r.pontos.map((p) => p.fases.find((f) => f.fase === fase)?.massa ?? 0)
  const todas = r.estabilidade.map((e) => ({ id: e.fase, nome: e.nome, v: valor(e.fase) }))
  const principais = todas.filter((s) => PRINCIPAIS[s.id]).map((s) => ({ ...s, cor: PRINCIPAIS[s.id] }))
  const resto = todas.filter((s) => !PRINCIPAIS[s.id]).sort((a, b) => Math.max(...b.v) - Math.max(...a.v))
  const cabe = resto.length <= MENORES.length + 1 ? resto.length : MENORES.length
  const menores: Serie[] = resto.slice(0, cabe).map((s, i) => ({ ...s, cor: MENORES[i] ?? CINZA, tracejada: i >= MENORES.length }))
  const sobra = resto.slice(cabe)
  if (sobra.length) {
    menores.push({
      id: '_outras', nome: `Outras (${sobra.length} fases somadas)`, cor: CINZA, tracejada: true,
      v: r.pontos.map((_, i) => sobra.reduce((a, s) => a + s.v[i], 0)),
    })
  }
  return { principais, menores, outras: sobra.map((s) => s.nome) }
}

const Traco = ({ cor, tracejada }: { cor: string; tracejada?: boolean }) => (
  <svg width="18" height="8" aria-hidden><line x1="0" x2="18" y1="4" y2="4" stroke={cor} strokeWidth="2.5" strokeDasharray={tracejada ? '4 3' : undefined} /></svg>
)

const Legenda = ({ series }: { series: Serie[] }) => (
  <div className="fs-legend">{series.map((s) => <span key={s.id}><Traco cor={s.cor} tracejada={s.tracejada} />{s.nome}</span>)}</div>
)

const NOME_CRIT: Record<string, string> = { liquidus: 'Liq.', solidus: 'Sol.', ae1: 'Ae₁', ae3: 'Ae₃', acm: 'Acm' }

export function PhaseChart({ r, T, onPick }: { r: StepResult; T: number; onPick: (T: number) => void }) {
  const [hover, setHover] = useState<number | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const { principais, menores, outras } = useMemo(() => seriesDe(r), [r])
  const Ts = r.pontos.map((p) => p.T)
  const x = scaleLinear([Ts[0], Ts[Ts.length - 1]], [ML, W - MR])
  const maxMenor = Math.max(0.5, ...menores.flatMap((s) => s.v))
  const y1 = scaleLinear([0, 100], [H1 - 26, 22])
  const y2 = scaleLinear([0, maxMenor * 1.05], [H2 - 34, 12]).nice()
  const crit = Object.entries(r.criticas).filter((c): c is [string, number] => c[1] != null).sort((a, b) => a[1] - b[1])

  const indice = (clientX: number) => {
    const b = ref.current!.getBoundingClientRect()
    const t = x.invert(((clientX - b.left) / b.width) * W)
    return Ts.reduce((m, v, i) => (Math.abs(v - t) < Math.abs(Ts[m] - t) ? i : m), 0)
  }

  const painel = (series: Serie[], y: typeof y1, H: number, base: number, titulo: string, comCriticas: boolean) => (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={titulo}>
      {y.ticks(4).map((t) => (
        <g key={t}>
          <line x1={ML} x2={W - MR} y1={y(t)} y2={y(t)} className="fs-grid" />
          <text x={ML - 7} y={y(t) + 4} textAnchor="end" className="fs-tick">{fmt(t)}</text>
        </g>
      ))}
      {crit.map(([k, v], i) => {
        // Temperaturas próximas (Ae1 e Ae3): um rótulo de cada lado.
        const perto = i > 0 && x(v) - x(crit[i - 1][1]) < 70
        return (
          <g key={k}>
            <line x1={x(v)} x2={x(v)} y1={comCriticas ? 16 : 8} y2={base} className="fs-crit" />
            {comCriticas && <text x={x(v) + (perto ? 2 : -2)} y={12} textAnchor={perto ? 'start' : 'end'} className="fs-critl">{NOME_CRIT[k]}</text>}
          </g>
        )
      })}
      {series.map((s) => (
        <path key={s.id} d={line<number>((_, i) => x(Ts[i]), (v) => y(v))(s.v) ?? ''} fill="none" stroke={s.cor} strokeWidth={2}
          strokeDasharray={s.tracejada ? '5 4' : undefined} strokeLinejoin="round" />
      ))}
      <line x1={x(T)} x2={x(T)} y1={comCriticas ? 22 : 8} y2={base} className="fs-sel" />
      {hover != null && <line x1={x(Ts[hover])} x2={x(Ts[hover])} y1={8} y2={base} className="fs-hover" />}
      {hover != null && series.filter((s) => s.v[hover] > 0).map((s) => (
        <circle key={s.id} cx={x(Ts[hover])} cy={y(s.v[hover])} r={4} fill={s.cor} stroke="#fff" strokeWidth={2} />
      ))}
      {x.ticks(8).map((t) => <text key={t} x={x(t)} y={base + 16} textAnchor="middle" className="fs-tick">{t}</text>)}
    </svg>
  )

  const px = hover != null ? (x(Ts[hover]) / W) * 100 : 0
  return (
    <div className="fs-chart" ref={ref} onPointerMove={(e) => setHover(indice(e.clientX))} onPointerLeave={() => setHover(null)}
      onClick={(e) => onPick(Math.round(Ts[indice(e.clientX)]))}>
      <div className="fs-ytitle">Matriz e líquido (% em massa)</div>
      <Legenda series={principais} />
      {painel(principais, y1, H1, H1 - 26, 'Fração de matriz e líquido em função da temperatura', true)}
      {menores.length > 0 && <>
        <div className="fs-ytitle">Demais fases, escala ampliada (% em massa)</div>
        <Legenda series={menores} />
        {painel(menores, y2, H2, H2 - 34, 'Fração das demais fases em função da temperatura', false)}
      </>}
      <div className="fs-xtitle">Temperatura (°C). Clique no gráfico para fixar a temperatura da tabela.</div>
      {outras.length > 0 && <p className="muted small">Somadas em “Outras”: {outras.join(', ')}.</p>}
      {hover != null && (
        <div className="fs-tip" style={px < 60 ? { left: `calc(${px}% + 14px)` } : { right: `calc(${100 - px}% + 14px)` }}>
          <b>{fmtT(Ts[hover])} °C</b>
          {r.pontos[hover].fases.filter((f) => f.massa >= 0.005).map((f) => <div key={f.fase}><span>{f.nome}</span><span>{fmt(f.massa)} %</span></div>)}
        </div>
      )}
    </div>
  )
}

export function ScheilChart({ r }: { r: StepResult }) {
  const s = r.scheil!
  const [h, setH] = useState<number | null>(null)
  const eq = r.pontos.filter((p) => p.T >= s.T_final - 30 && p.T <= s.curva[0].T)
    .map((p) => ({ T: p.T, fs: 1 - (p.fases.find((f) => f.fase === 'LIQUID')?.molar ?? 0) / 100 }))
  const H = 280, base = H - 40
  const x = scaleLinear([0, 1], [ML, W - MR])
  const y = scaleLinear([Math.min(s.T_final, ...eq.map((p) => p.T)), s.curva[0].T], [base, 12]).nice()
  const l = line<{ T: number; fs: number }>((p) => x(p.fs), (p) => y(p.T))
  const p = h != null ? s.curva[h] : null
  return (
    <div className="fs-chart" onPointerLeave={() => setH(null)} onPointerMove={(e) => {
      const b = e.currentTarget.getBoundingClientRect()
      const f = x.invert(((e.clientX - b.left) / b.width) * W)
      setH(s.curva.reduce((m, q, i) => (Math.abs(q.fs - f) < Math.abs(s.curva[m].fs - f) ? i : m), 0))
    }}>
      <div className="fs-ytitle">Temperatura (°C)</div>
      <div className="fs-legend">
        <span><Traco cor="#f47230" />Scheil (sem difusão no sólido)</span>
        <span><Traco cor="#257de0" tracejada />Equilíbrio</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Temperatura em função da fração solidificada">
        {y.ticks(5).map((t) => (
          <g key={t}>
            <line x1={ML} x2={W - MR} y1={y(t)} y2={y(t)} className="fs-grid" />
            <text x={ML - 7} y={y(t) + 4} textAnchor="end" className="fs-tick">{t}</text>
          </g>
        ))}
        {x.ticks(5).map((t) => <text key={t} x={x(t)} y={base + 16} textAnchor="middle" className="fs-tick">{Math.round(t * 100)}</text>)}
        <path d={l(eq) ?? ''} fill="none" stroke="#257de0" strokeWidth={2} strokeDasharray="5 4" />
        <path d={l(s.curva) ?? ''} fill="none" stroke="#f47230" strokeWidth={2} />
        {p && <circle cx={x(p.fs)} cy={y(p.T)} r={4} fill="#f47230" stroke="#fff" strokeWidth={2} />}
      </svg>
      <div className="fs-xtitle">Fração solidificada (% em átomos){p ? `: ${fmt(p.fs * 100)} % a ${fmtT(p.T)} °C` : ''}</div>
    </div>
  )
}

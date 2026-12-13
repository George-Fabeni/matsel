import { useMemo, useState } from 'react'
import { useStore, useSelection } from '../../store'
import { fmt } from '../../core/format'
import type { MaterialRecord } from '../../core/types'
import type { MaterialDB } from '../../core/data/source'

// Casos de viga: δ = F·L³/(k_d·E·I) e M_máx = F·L/k_m (F = carga total).
const SUPPORTS = {
  ssCenter: { label: 'Biapoiada, carga no centro', kd: 48, km: 4 },
  ssUniform: { label: 'Biapoiada, carga distribuída', kd: 384 / 5, km: 8 },
  cantTip: { label: 'Engastada (balanço), carga na ponta', kd: 3, km: 1 },
  cantUniform: { label: 'Engastada (balanço), carga distribuída', kd: 8, km: 2 },
  ffCenter: { label: 'Biengastada, carga no centro', kd: 192, km: 8 },
}
type SupportKey = keyof typeof SUPPORTS
type Section = 'rect' | 'circ' | 'tube'

const mid = (db: MaterialDB, m: MaterialRecord, k: string) => {
  const r = db.value(m, k)
  if (!r) return NaN
  return r[0] > 0 && r[1] > 0 ? Math.sqrt(r[0] * r[1]) : (r[0] + r[1]) / 2
}

interface Geo { b: number; h: number; d: number; D: number; t: number }

function sectionProps(s: Section, g: Geo) {
  // Entrada em mm, saída em m.
  const mm = 1e-3
  if (s === 'rect') { const b = g.b * mm, h = g.h * mm; return { A: b * h, I: (b * h ** 3) / 12, c: h / 2 } }
  if (s === 'circ') { const d = g.d * mm; return { A: (Math.PI * d ** 2) / 4, I: (Math.PI * d ** 4) / 64, c: d / 2 } }
  const D = g.D * mm, t = Math.min(g.t, g.D / 2) * mm, di = D - 2 * t
  return { A: (Math.PI * (D ** 2 - di ** 2)) / 4, I: (Math.PI * (D ** 4 - di ** 4)) / 64, c: D / 2 }
}

/** Dimensão livre necessária (h, d ou D) para atender rigidez e resistência. */
function sizeFor(s: Section, g: Geo, Ireq: number, Zreq: number): number {
  const mm = 1e-3
  if (s === 'rect') { const b = g.b * mm; return Math.max(Math.cbrt((12 * Ireq) / b), Math.sqrt((6 * Zreq) / b)) / mm }
  if (s === 'circ') return Math.max(Math.pow((64 * Ireq) / Math.PI, 0.25), Math.cbrt((32 * Zreq) / Math.PI)) / mm
  // Tubo com razão D/t mantida: I ∝ D⁴, Z ∝ D³.
  const ratio = g.t / g.D
  const unit = sectionProps('tube', { ...g, D: 1000, t: 1000 * ratio })
  return Math.max(Math.pow(Ireq / unit.I, 0.25), Math.cbrt(Zreq / (unit.I / unit.c))) * 1000
}

export function CalcView() {
  const db = useStore((s) => s.db)!
  const selectedId = useStore((s) => s.selectedId)
  const sel = useSelection()!
  const [matId, setMatId] = useState<string>(() => selectedId ?? (sel.ranked.length ? db.materials[sel.ranked[0]].id : db.materials[0].id))
  const [support, setSupport] = useState<SupportKey>('ssCenter')
  const [section, setSection] = useState<Section>('rect')
  const [F, setF] = useState(1000)
  const [L, setL] = useState(1000)
  const [geo, setGeo] = useState<Geo>({ b: 30, h: 50, d: 40, D: 50, t: 3 })
  const [dmax, setDmax] = useState(5)
  const [SF, setSF] = useState(1.5)
  const m = db.get(matId) ?? db.materials[0]

  const sp = SUPPORTS[support]
  const Lm = L * 1e-3
  const calc = (mat: MaterialRecord, g: Geo) => {
    const E = mid(db, mat, 'E') * 1e9
    const sy = mid(db, mat, 'sy') * 1e6
    const rho = mid(db, mat, 'rho')
    const { A, I, c } = sectionProps(section, g)
    const delta = (F * Lm ** 3) / (sp.kd * E * I)
    const Mmax = (F * Lm) / sp.km
    const sigma = (Mmax * c) / I
    const mass = A * Lm * rho
    return { E, sy, rho, A, I, delta: delta * 1e3, sigma: sigma / 1e6, n: sy / sigma, mass, cost: mass * mid(db, mat, 'Cm'), co2: mass * mid(db, mat, 'CO2') }
  }
  const r = calc(m, geo)

  // Dimensionamento dos melhores candidatos da seleção com a mesma geometria e cargas.
  const sizing = useMemo(() => {
    const pool = (sel.ranked.length ? sel.ranked : db.materials.map((_, i) => i)).slice(0, 15)
    return pool.map((i) => {
      const mat = db.materials[i]
      const E = mid(db, mat, 'E') * 1e9
      const sy = mid(db, mat, 'sy') * 1e6
      const rho = mid(db, mat, 'rho')
      if (![E, sy, rho].every(Number.isFinite)) return null
      const Ireq = (F * Lm ** 3) / (sp.kd * E * (dmax * 1e-3))
      const Zreq = (SF * (F * Lm) / sp.km) / sy
      const dim = sizeFor(section, geo, Ireq, Zreq)
      const g2: Geo = section === 'rect' ? { ...geo, h: dim } : section === 'circ' ? { ...geo, d: dim } : { ...geo, D: dim, t: dim * (geo.t / geo.D) }
      const res = calc(mat, g2)
      const governs = res.delta >= dmax * 0.999 ? 'rigidez' : 'resistência'
      return { mat, dim, ...res, governs }
    }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => a.mass - b.mass)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, F, L, support, section, geo, dmax, SF, db])

  const numField = (label: string, v: number, set: (n: number) => void, unit: string) => (
    <label className="calc-field">{label}
      <span className="row"><input className="num" type="number" value={v} onChange={(e) => set(Number(e.target.value))} /><span className="muted">{unit}</span></span>
    </label>
  )
  const free = section === 'rect' ? 'altura h' : section === 'circ' ? 'diâmetro d' : 'diâmetro externo D (D/t fixo)'

  return (
    <div className="calc pad">
      <h1>Cálculo de viga em flexão</h1>
      <p className="muted">Usa os valores médios (média geométrica da faixa) do material. Unidades: N, mm, MPa.</p>
      <div className="calc-grid">
        <section className="card">
          <h2>Entrada</h2>
          <label className="calc-field">Material
            <select value={m.id} onChange={(e) => setMatId(e.target.value)}>
              {selectedId && db.get(selectedId) && <option value={selectedId}>{db.get(selectedId)!.name} (selecionado)</option>}
              {sel.ranked.slice(0, 50).map((i) => <option key={db.materials[i].id} value={db.materials[i].id}>{db.materials[i].name}</option>)}
            </select>
          </label>
          <label className="calc-field">Apoio e carga
            <select value={support} onChange={(e) => setSupport(e.target.value as SupportKey)}>
              {Object.entries(SUPPORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>
          <div className="row wrap">
            {numField('Carga total F', F, setF, 'N')}
            {numField('Vão L', L, setL, 'mm')}
          </div>
          <label className="calc-field">Seção
            <select value={section} onChange={(e) => setSection(e.target.value as Section)}>
              <option value="rect">Retangular maciça</option>
              <option value="circ">Circular maciça</option>
              <option value="tube">Tubo circular</option>
            </select>
          </label>
          <div className="row wrap">
            {section === 'rect' && <>{numField('Largura b', geo.b, (b) => setGeo({ ...geo, b }), 'mm')}{numField('Altura h', geo.h, (h) => setGeo({ ...geo, h }), 'mm')}</>}
            {section === 'circ' && numField('Diâmetro d', geo.d, (d) => setGeo({ ...geo, d }), 'mm')}
            {section === 'tube' && <>{numField('Diâmetro D', geo.D, (D) => setGeo({ ...geo, D }), 'mm')}{numField('Parede t', geo.t, (t) => setGeo({ ...geo, t }), 'mm')}</>}
          </div>
        </section>

        <section className="card">
          <h2>Resultado para {m.name}</h2>
          <dl className="kv big">
            <div><dt>Flecha máxima</dt><dd>{fmt(r.delta)} mm</dd></div>
            <div><dt>Tensão máxima de flexão</dt><dd>{fmt(r.sigma)} MPa</dd></div>
            <div><dt>Fator de segurança ao escoamento</dt><dd className={r.n < 1 ? 'bad' : r.n < SF ? 'warn' : 'good'}>{fmt(r.n)}</dd></div>
            <div><dt>Massa</dt><dd>{fmt(r.mass)} kg</dd></div>
            <div><dt>Custo do material</dt><dd>{fmt(r.cost)} EUR</dd></div>
            <div><dt>CO₂ da produção</dt><dd>{fmt(r.co2)} kg</dd></div>
            <div><dt>Momento de inércia</dt><dd>{fmt(r.I * 1e12)} mm⁴</dd></div>
            <div><dt>E · σy · ρ usados</dt><dd>{fmt(r.E / 1e9)} GPa · {fmt(r.sy / 1e6)} MPa · {fmt(r.rho)} kg/m³</dd></div>
          </dl>
        </section>
      </div>

      <section className="card">
        <div className="row wrap between">
          <h2>Otimizar: dimensionar os melhores candidatos</h2>
          <div className="row wrap">
            {numField('Flecha admissível', dmax, setDmax, 'mm')}
            {numField('Fator de segurança', SF, setSF, '')}
          </div>
        </div>
        <p className="muted">Para cada candidato da seleção, calcula a menor {free} que atende à flecha e à resistência, e ordena pela massa resultante.</p>
        <div className="table-scroll">
          <table className="rt">
            <thead><tr><th>#</th><th style={{ width: '34%' }}>Material</th><th className="num">{free}</th><th className="num">Massa (kg)</th><th className="num">Custo (EUR)</th><th className="num">CO₂ (kg)</th><th>Governa</th></tr></thead>
            <tbody>
              {sizing.map((s, k) => (
                <tr key={s.mat.id} onClick={() => setMatId(s.mat.id)}>
                  <td>{k + 1}</td><td className="name">{s.mat.name}</td><td className="num">{fmt(s.dim)} mm</td>
                  <td className="num strong">{fmt(s.mass)}</td><td className="num">{fmt(s.cost)}</td><td className="num">{fmt(s.co2)}</td><td>{s.governs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

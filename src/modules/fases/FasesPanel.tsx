import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../store'
import { fmt } from '../../core/format'
import type { MaterialRecord } from '../../core/types'
import { baseDe, composicaoDe } from '../../core/fases/composicao'
import { calcularEquilibrio, calcularStep, ServidorDesligado, type Composicao, type EqResult, type Pedido, type Sistema, type StepResult } from '../../core/fases/api'
import { nominais } from '../../core/fases/nominais'
import { PhaseChart, ScheilChart } from './PhaseChart'
import { Microestrutura } from './Microestrutura'
import { fmt2, fmtT } from './formato'

const ELEMENTOS: Record<Sistema, string[]> = {
  aco: ['C', 'Mn', 'Si', 'P', 'S', 'Cr', 'Ni', 'Mo', 'V', 'W', 'Nb', 'Ti', 'Cu', 'Al', 'Co', 'B', 'N', 'Ta'],
  al: ['Si', 'Fe', 'Cu', 'Mn', 'Mg', 'Cr', 'Ni', 'Zn', 'Ti', 'Zr', 'Sc'],
}
const CRIT: [keyof StepResult['criticas'], string, string][] = [
  ['liquidus', 'Liquidus', 'Início da solidificação da matriz'],
  ['solidus', 'Solidus', 'Primeiro líquido ao aquecer'],
  ['ae3', 'Ae₃', 'Acima, não há ferrita'],
  ['acm', 'Acm', 'Acima, a cementita se dissolve'],
  ['ae1', 'Ae₁', 'Abaixo, não há austenita'],
]

// Edições e resultados da sessão, para não perder ao trocar de material.
interface Sessao { w: Composicao; grafita: boolean; res?: StepResult; feito?: string }
const sessao = new Map<string, Sessao>()

export function FasesPanel({ m, sistema }: { m: MaterialRecord; sistema: Sistema }) {
  const db = useStore((s) => s.db)!
  const origem = useMemo(() => composicaoDe(m, sistema, db), [m, sistema, db])
  const base = baseDe(sistema)
  const salvo = sessao.get(m.id)
  const [w, setW] = useState<Composicao>(salvo?.w ?? origem.composicao)
  const [grafita, setGrafita] = useState(salvo?.grafita ?? /^Cast iron(?!, white)/.test(m.name))
  const [res, setRes] = useState<StepResult | undefined>(salvo?.res)
  const [feito, setFeito] = useState<string | undefined>(salvo?.feito)
  const [estado, setEstado] = useState<'' | 'equilibrio' | 'scheil'>('')
  const [erro, setErro] = useState<string | null>(null)
  const [vista, setVista] = useState<'eq' | 'scheil'>('eq')
  const [T, setT] = useState(sistema === 'aco' ? 700 : 175)
  const [eq, setEq] = useState<EqResult | null>(null)
  const [erroEq, setErroEq] = useState<string | null>(null)
  const ctrl = useRef<AbortController | null>(null)

  useEffect(() => () => ctrl.current?.abort(), [])
  useEffect(() => { sessao.set(m.id, { w, grafita, res, feito }) }, [m.id, w, grafita, res, feito])

  const pedido: Pedido = { sistema, composicao: w, grafita }
  const chave = JSON.stringify(pedido)
  const desatualizado = !!res && feito !== chave
  const soma = Object.values(w).reduce((a, b) => a + b, 0)

  const calcular = async () => {
    ctrl.current?.abort()
    const c = new AbortController()
    ctrl.current = c
    setErro(null)
    setEstado('equilibrio')
    try {
      const r = await calcularStep(pedido, false, c.signal)
      setRes(r)
      setFeito(chave)
      setEstado('scheil')
      setRes(await calcularStep(pedido, true, c.signal))
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      setErro(e instanceof ServidorDesligado ? 'desligado' : (e as Error).message)
    }
    if (ctrl.current === c) setEstado('')
  }

  // Tabela na temperatura escolhida: cálculo exato; enquanto espera, mostra o ponto vizinho da varredura.
  useEffect(() => {
    setEq(null)
    setErroEq(null)
    if (!feito) return
    const c = new AbortController()
    const t = setTimeout(() => {
      calcularEquilibrio(JSON.parse(feito) as Pedido, T, c.signal).then(setEq).catch((e: Error) => {
        if (e.name !== 'AbortError') setErroEq(e instanceof ServidorDesligado ? 'Servidor de cálculo desligado.' : e.message)
      })
    }, 350)
    return () => { clearTimeout(t); c.abort() }
  }, [T, feito])

  const perto = res?.pontos.reduce((a, p) => (Math.abs(p.T - T) < Math.abs(a.T - T) ? p : a))
  const linha = eq ?? perto
  const Tmin = res?.pontos[0].T ?? 0
  const Tmax = res?.pontos[res.pontos.length - 1].T ?? 0

  return (
    <div className="fs">
      <div className="fs-aviso" role="note">
        <b>Estimativa de equilíbrio termodinâmico, sem cinética.</b> Não considera velocidade de resfriamento, tempo, tamanho de grão nem deformação.
        Serve para estudo e triagem, não para especificar tratamento térmico.
      </div>

      <section className="ds-section">
        <div className="row between wrap">
          <h2>Composição usada no cálculo (% em massa)</h2>
          <span className="row wrap">
            <select aria-label="Carregar liga nominal" value="" onChange={(e) => {
              const n = nominais.find((x) => x.sistema === sistema && x.id === e.target.value)
              if (n) setW({ ...n.w })
            }}>
              <option value="">Carregar liga nominal…</option>
              {nominais.filter((n) => n.sistema === sistema).map((n) => <option key={n.id} value={n.id}>{n.id}</option>)}
            </select>
            {origem.tipo !== 'vazia' && <button className="btn small" onClick={() => setW(origem.composicao)}>Restaurar</button>}
          </span>
        </div>
        <p className={origem.tipo === 'ficha' ? 'muted small' : 'small fs-note'}>{origem.texto}</p>
        <div className="fs-comp">
          <div className="fs-el"><label>{base}</label><output>{fmt2(100 - soma)}</output><small>balanço</small></div>
          {Object.entries(w).map(([el, v]) => {
            const f = origem.faixas[el]
            return (
              <div className="fs-el" key={el}>
                <label htmlFor={`fs-${el}`}>{el}</label>
                <input id={`fs-${el}`} type="number" min={0} step="any" value={v} onChange={(e) => setW({ ...w, [el]: Math.max(0, Number(e.target.value)) })} />
                <button className="icon-btn" aria-label={`Remover ${el}`} title={`Remover ${el}`}
                  onClick={() => setW(Object.fromEntries(Object.entries(w).filter(([k]) => k !== el)))}>×</button>
                {f && <small>ficha: {fmt(f[0])} – {fmt(f[1])}</small>}
              </div>
            )
          })}
          <select aria-label="Adicionar elemento" value="" onChange={(e) => e.target.value && setW({ ...w, [e.target.value]: 0.1 })}>
            <option value="">+ elemento</option>
            {ELEMENTOS[sistema].filter((e) => !(e in w)).map((e) => <option key={e}>{e}</option>)}
          </select>
        </div>
        <div className="row wrap">
          <button className="btn primary" disabled={estado === 'equilibrio' || soma <= 0 || soma >= 50} onClick={calcular}>
            {estado === 'equilibrio' ? 'Calculando…' : 'Calcular fases'}
          </button>
          {sistema === 'aco' && (
            <label className="inline"><input type="checkbox" checked={grafita} onChange={(e) => setGrafita(e.target.checked)} />Permitir grafita (ferros fundidos)</label>
          )}
          <span className="muted small" aria-live="polite">
            {estado === 'equilibrio' ? 'O primeiro cálculo de uma liga leva de 15 s a 1 min e meio, conforme o número de elementos; depois fica guardado.'
              : estado === 'scheil' ? 'Equilíbrio pronto. Simulando a solidificação (Scheil)…'
                : desatualizado ? 'A composição mudou: calcule de novo para atualizar.' : ''}
          </span>
        </div>
        {erro === 'desligado' ? (
          <p className="error">O servidor de cálculo não respondeu. Rode <b>Fechar MatSel.cmd</b> e depois <b>Abrir MatSel.cmd</b>, que inicia os dois juntos. Se acabou de abrir, espere uns 30 s e tente de novo.</p>
        ) : erro && <p className="error">{erro}</p>}
      </section>

      {res && (
        <div className={desatualizado ? 'fs-old' : undefined}>
          {res.avisos.map((a) => <p key={a} className="small fs-note">{a}</p>)}
          {res.ignorados.length > 0 && (
            <p className="small muted">Elementos ignorados: {res.ignorados.map((i) => `${i.elemento} (${fmt(i.pct)} %, ${i.motivo})`).join('; ')}.</p>
          )}
          <div className="fs-crits">
            {CRIT.filter(([k]) => res.criticas[k] != null).map(([k, n, d]) => (
              <div key={k}><small>{n}</small><b>{fmtT(res.criticas[k]!)} °C</b><small>{d}</small></div>
            ))}
          </div>

          <section className="ds-section">
            <div className="row between wrap">
              <h2>{vista === 'eq' ? 'Fases em equilíbrio × temperatura' : 'Solidificação'}</h2>
              <span className="fs-seg" role="group" aria-label="Gráfico">
                <button aria-pressed={vista === 'eq'} onClick={() => setVista('eq')}>Equilíbrio</button>
                <button aria-pressed={vista === 'scheil'} disabled={!res.scheil} onClick={() => setVista('scheil')}>Solidificação (Scheil)</button>
              </span>
            </div>
            {vista === 'eq' || !res.scheil ? <PhaseChart r={res} T={T} onPick={setT} /> : (
              <>
                <ScheilChart r={res} />
                <p>
                  Fim da solidificação por Scheil: <b>{fmtT(res.scheil.T_final)} °C</b>
                  {res.criticas.solidus ? ` (equilíbrio: ${fmtT(res.criticas.solidus)} °C)` : ''}.
                  {!res.scheil.completo && ` Parou sem convergir, com ${fmt(res.scheil.liquido_restante * 100)} % de líquido.`}
                  {sistema === 'aco' && ' Nos aços o C difunde rápido no sólido, então Scheil exagera a segregação.'}
                </p>
                <table className="ds-table">
                  <thead><tr><th>Fase formada na solidificação</th><td className="num">% em massa</td></tr></thead>
                  <tbody>{res.scheil.fases.filter((f) => f.massa >= 0.01).map((f) => <tr key={f.fase}><th scope="row">{f.nome}</th><td className="num">{fmt(f.massa)}</td></tr>)}</tbody>
                </table>
              </>
            )}
          </section>

          <section className="ds-section">
            <div className="row between wrap">
              <h2>Fases a uma temperatura</h2>
              <label className="inline">T <input className="num" type="number" value={T} min={Tmin} max={Tmax} onChange={(e) => setT(Number(e.target.value))} /> °C</label>
            </div>
            {erroEq && <p className="error">{erroEq}{perto && ` Mostrando o ponto calculado mais próximo (${fmtT(perto.T)} °C).`}</p>}
            {linha && (
              <table className={`ds-table ${eq || erroEq ? '' : 'fs-wait'}`}>
                <thead><tr><th>Fase</th><td className="num">% massa</td><td className="num">% átomos</td><td className="txt">Composição da fase (% em massa)</td></tr></thead>
                <tbody>
                  {linha.fases.map((f) => (
                    <tr key={f.fase}>
                      <th scope="row">{f.nome}</th><td className="num">{fmt(f.massa)}</td><td className="num">{fmt(f.molar)}</td>
                      <td className="txt muted">{Object.entries(f.comp).filter(([, v]) => v >= 0.01).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([e, v]) => `${e} ${fmt(v)}`).join(' · ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <Microestrutura m={res.microestrutura} />

          <details className="ds-section ds-collapse">
            <summary><h2>Faixa de estabilidade de cada fase</h2><span className="caret" aria-hidden>▸</span></summary>
            <table className="ds-table">
              <thead><tr><th>Fase</th><td>Existe de</td><td>até</td><td className="num">Máximo (% átomos)</td></tr></thead>
              <tbody>
                {res.estabilidade.map((e) => (
                  <tr key={e.fase}>
                    <th scope="row">{e.nome}</th>
                    <td>{e.de == null ? `≤ ${fmtT(Tmin)} °C` : `${fmtT(e.de)} °C`}</td>
                    <td>{e.ate == null ? `≥ ${fmtT(Tmax)} °C` : `${fmtT(e.ate)} °C`}</td>
                    <td className="num">{fmt(e.max_molar)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
          <p className="muted small">Cálculo local com pycalphad e a base aberta da MatCalc, TU Wien: {res.base_dados}. Licença ODbL 1.0.</p>
        </div>
      )}
    </div>
  )
}

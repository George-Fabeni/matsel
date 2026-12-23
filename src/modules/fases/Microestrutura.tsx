import { fmt } from '../../core/format'
import type { Item, Micro } from '../../core/fases/api'
import { fmtT } from './formato'

const Barras = ({ itens }: { itens: Item[] }) => (
  <div className="fs-bars">
    {itens.map((i) => (
      <div key={i.nome}>
        <span>{i.nome}</span>
        <span className="fs-bar"><i style={{ width: `${Math.min(100, i.pct)}%` }} /></span>
        <span className="num">{fmt(i.pct)} %</span>
      </div>
    ))}
  </div>
)

export function Microestrutura({ m }: { m: Micro }) {
  const { lento, tempera, endurecedoras, solubilizacao, insoluveis } = m
  return (
    <section className="ds-section">
      <h2>Microestrutura provável</h2>
      <p>{m.resumo}</p>
      <div className="fs-cols">
        {lento && (
          <div>
            <h3>Resfriamento lento (forno)</h3>
            <Barras itens={lento.itens} />
            <p className="muted small">
              Regra da alavanca a {fmtT(lento.T_ref)} °C{m.tipo === 'ferro fundido' ? '.' : ': a austenita que resta vira perlita.'}
              {lento.ferrita_total != null && lento.carboneto_total != null
                && ` Contando a perlita, o total é ${fmt(lento.ferrita_total)} % de ferrita e ${fmt(lento.carboneto_total)} % de carbonetos.`}
            </p>
          </div>
        )}
        {tempera && (
          <div>
            <h3>{m.tipo === 'inox' ? 'Resfriamento rápido' : 'Têmpera'} de {fmtT(tempera.T_aust)} °C até 25 °C</h3>
            <Barras itens={tempera.itens} />
            <p className="muted small">
              {tempera.ms < -50 ? 'Ms bem abaixo da temperatura ambiente' : `Ms ≈ ${tempera.ms} °C`} ({tempera.modelo_ms}), com {fmt(tempera.C_austenita)} % de C na austenita; fração por Koistinen-Marburger.
              Supõe resfriamento rápido o bastante para evitar perlita e bainita.
              {tempera.ms_fora_faixa && ' Composição fora da faixa da equação de Ms: valor só indicativo.'}
            </p>
          </div>
        )}
        {!!endurecedoras?.length && (
          <div className="fs-wide">
            <h3>Fases que podem precipitar no envelhecimento</h3>
            <table className="ds-table">
              <thead><tr><th>Fase</th><td>A {fmtT(m.T_envelhecimento ?? 175)} °C</td><td>Dissolve acima de</td><td className="txt">Sequência usual de precipitação</td></tr></thead>
              <tbody>
                {endurecedoras.map((f) => (
                  <tr key={f.fase}><th scope="row">{f.nome}</th><td>{fmt(f.pct_envelhecido)} %</td><td>{f.solvus ? `${fmtT(f.solvus)} °C` : '–'}</td><td className="txt">{f.sequencia}</td></tr>
                ))}
              </tbody>
            </table>
            {solubilizacao && (solubilizacao.ate > solubilizacao.de
              ? <p>Janela de solubilização calculada: <b>{fmtT(solubilizacao.de)} a {fmtT(solubilizacao.ate)} °C</b> (limite 10 °C abaixo do solidus calculado). O solidus real pode ser dezenas de graus menor: confira o limite da liga em norma.</p>
              : <p>Janela de solubilização muito estreita: no máximo {fmtT(solubilizacao.ate)} °C.</p>)}
          </div>
        )}
        {!!insoluveis?.length && (
          <div>
            <h3>Partículas que não se dissolvem</h3>
            <table className="ds-table">
              <tbody>{insoluveis.map((i) => <tr key={i.nome}><th scope="row">{i.nome}</th><td className="num">{fmt(i.pct)} %</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
      {m.notas.map((n) => <p key={n} className="small fs-note">{n}</p>)}
    </section>
  )
}

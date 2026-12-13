import { useEffect, useMemo, useRef, useState } from 'react'
import { scaleLinear, scaleLog } from 'd3-scale'
import { polygonHull } from 'd3-polygon'
import { line, curveCatmullRomClosed } from 'd3-shape'
import { useStore, useSelection } from '../store'
import { compile, evaluate, evaluateAt, exprTitle, type Evaluated } from '../core/expr'
import { groupOf, groupDef, groups } from '../core/labels'
import { fmt, superscript, uid } from '../core/format'
import type { ChartDef, IndexRequirement } from '../core/types'

const M = { top: 16, right: 20, bottom: 52, left: 70 }

type Scale = ((v: number) => number) & { invert(v: number): number; ticks(n?: number): number[] }

function makeScale(log: boolean, domain: [number, number], range: [number, number]): Scale {
  return (log ? scaleLog().domain(domain).range(range).clamp(false) : scaleLinear().domain(domain).range(range)) as unknown as Scale
}

function niceTicks(s: Scale, log: boolean, domain: [number, number]): number[] {
  if (!log) return s.ticks(8)
  const a = Math.floor(Math.log10(domain[0]))
  const b = Math.ceil(Math.log10(domain[1]))
  const step = Math.max(1, Math.ceil((b - a) / 9))
  const out: number[] = []
  for (let e = a; e <= b; e += step) {
    const v = 10 ** e
    if (v >= domain[0] && v <= domain[1]) out.push(v)
  }
  return out
}

function tickLabel(t: number): string {
  const e = Math.log10(Math.abs(t))
  if (t > 0 && Number.isInteger(Math.round(e * 1e6) / 1e6) && Math.abs(e) >= 4) return `10${superscript(Math.round(e))}`
  return fmt(t)
}

function dataDomain(vals: (Evaluated | null)[], log: boolean): [number, number] {
  let lo = Infinity
  let hi = -Infinity
  for (const v of vals) {
    if (!v) continue
    const a = log ? (v.lo > 0 ? v.lo : v.mid) : v.lo
    if (log && a <= 0) continue
    if (a < lo) lo = a
    if (v.hi > hi) hi = v.hi
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return log ? [0.1, 10] : [0, 1]
  if (log) return [lo / 1.6, hi * 1.6]
  const pad = (hi - lo) * 0.06 || 1
  return [lo - pad, hi + pad]
}

export function AshbyChart({ chart }: { chart: ChartDef }) {
  const db = useStore((s) => s.db)!
  const sel = useSelection()!
  const reqs = useStore((s) => s.project.requirements)
  const selectedId = useStore((s) => s.selectedId)
  const tool = useStore((s) => s.tool)
  const hideFailed = useStore((s) => s.hideFailed)
  const showEnvelopes = useStore((s) => s.showEnvelopes)
  const { select, openDatasheet, addRequirement, updateRequirement } = useStore.getState()

  const wrapRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 800, h: 500 })
  const [zoom, setZoom] = useState<{ x: [number, number]; y: [number, number] } | null>(null)
  const [hover, setHover] = useState<{ i: number; px: number; py: number } | null>(null)
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null)
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number; mode: 'box' | 'pan'; dom?: { x: [number, number]; y: [number, number] } } | null>(null)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.max(320, e.contentRect.width), h: Math.max(280, e.contentRect.height) }))
    ro.observe(el)
    // A roda do mouse dá zoom no gráfico em vez de rolar a página.
    const stop = (e: WheelEvent) => e.preventDefault()
    el.addEventListener('wheel', stop, { passive: false })
    return () => { ro.disconnect(); el.removeEventListener('wheel', stop) }
  }, [])

  useEffect(() => setZoom(null), [chart.x.expr, chart.y.expr, chart.x.log, chart.y.log])

  const cx = useMemo(() => compile(chart.x.expr, db), [chart.x.expr, db])
  const cy = useMemo(() => compile(chart.y.expr, db), [chart.y.expr, db])
  const xs = useMemo(() => db.materials.map((m) => evaluate(cx, m, db)), [cx, db])
  const ys = useMemo(() => db.materials.map((m) => evaluate(cy, m, db)), [cy, db])
  const baseX = useMemo(() => dataDomain(xs, chart.x.log), [xs, chart.x.log])
  const baseY = useMemo(() => dataDomain(ys, chart.y.log), [ys, chart.y.log])
  const domX = zoom?.x ?? baseX
  const domY = zoom?.y ?? baseY

  const W = size.w
  const H = size.h
  const sx = makeScale(chart.x.log, domX, [M.left, W - M.right])
  const sy = makeScale(chart.y.log, domY, [H - M.bottom, M.top])

  // Geometria das elipses em pixels.
  const shapes = useMemo(() => {
    const out: ({ cx: number; cy: number; rx: number; ry: number; g: string } | null)[] = []
    for (let i = 0; i < db.materials.length; i++) {
      const x = xs[i]
      const y = ys[i]
      if (!x || !y || (chart.x.log && x.mid <= 0) || (chart.y.log && y.mid <= 0)) {
        out.push(null)
        continue
      }
      const x0 = sx(chart.x.log ? Math.max(x.lo, x.mid / 1e6) : x.lo)
      const x1 = sx(x.hi)
      const y0 = sy(chart.y.log ? Math.max(y.lo, y.mid / 1e6) : y.lo)
      const y1 = sy(y.hi)
      out.push({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rx: Math.max(2.5, Math.abs(x1 - x0) / 2), ry: Math.max(2.5, Math.abs(y1 - y0) / 2), g: groupOf(db.materials[i]) })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [xs, ys, W, H, domX[0], domX[1], domY[0], domY[1], chart.x.log, chart.y.log, db])

  const envelopes = useMemo(() => {
    if (!showEnvelopes) return []
    const byG = new Map<string, [number, number][]>()
    shapes.forEach((s) => {
      if (!s) return
      const pts = byG.get(s.g) ?? []
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2
        pts.push([s.cx + (s.rx + 4) * Math.cos(a), s.cy + (s.ry + 4) * Math.sin(a)])
      }
      byG.set(s.g, pts)
    })
    const gen = line().curve(curveCatmullRomClosed.alpha(0.5))
    return [...byG.entries()].map(([g, pts]) => {
      const hull = polygonHull(pts)
      return { g, d: hull ? gen(hull) ?? '' : '', n: pts.length / 8 }
    }).filter((e) => e.d && e.n >= 2)
  }, [shapes, showEnvelopes])

  // Linha de índice: disponível quando o índice usa só as propriedades dos eixos.
  const indexReq = reqs.find((r): r is IndexRequirement => r.kind === 'index' && r.enabled)
  const xProp = db.prop(chart.x.expr.trim())
  const yProp = db.prop(chart.y.expr.trim())
  const ic = indexReq ? compile(indexReq.expr, db) : null
  const indexDrawable = !!(ic && !ic.error && xProp && yProp && ic.vars.every((v) => v === xProp.key || v === yProp.key))
  const Mxy = (x: number, y: number) => (ic && xProp && yProp ? evaluateAt(ic, { [xProp.key]: x, [yProp.key]: y }) : NaN)

  const indexPath = useMemo(() => {
    if (!indexDrawable || !indexReq || indexReq.threshold === undefined) return null
    const T = indexReq.threshold
    const pts: string[] = []
    for (let k = 0; k <= 80; k++) {
      const px = M.left + ((W - M.left - M.right) * k) / 80
      const x = sx.invert(px)
      // Bisseção em y (em pixels) para achar M(x, y) = T.
      let a = M.top - 2000
      let b = H - M.bottom + 2000
      const fa = Mxy(x, sy.invert(a)) - T
      const fb = Mxy(x, sy.invert(b)) - T
      if (!Number.isFinite(fa) || !Number.isFinite(fb) || fa * fb > 0) continue
      for (let it = 0; it < 40; it++) {
        const mid = (a + b) / 2
        const fm = Mxy(x, sy.invert(mid)) - T
        if (fm * fa > 0) a = mid
        else b = mid
      }
      pts.push(`${px.toFixed(1)},${((a + b) / 2).toFixed(1)}`)
    }
    return pts.length > 1 ? `M${pts.join('L')}` : null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indexDrawable, indexReq?.threshold, indexReq?.expr, W, H, domX[0], domX[1], domY[0], domY[1], chart.x.log, chart.y.log])

  const boxes = reqs.filter((r) => r.kind === 'box' && r.chartId === chart.id) as Extract<(typeof reqs)[number], { kind: 'box' }>[]

  const labelSet = new Set<number>()
  sel.ranked.slice(0, sel.rankReq ? 6 : 0).forEach((i) => labelSet.add(i))
  const selIdx = selectedId ? db.materials.findIndex((m) => m.id === selectedId) : -1
  if (selIdx >= 0) labelSet.add(selIdx)

  const local = (e: React.MouseEvent) => {
    const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
    return { px: e.clientX - r.left, py: e.clientY - r.top }
  }

  const onDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return
    const { px, py } = local(e)
    if (tool === 'index') {
      if (!indexDrawable || !indexReq) return
      const T = Mxy(sx.invert(px), sy.invert(py))
      if (Number.isFinite(T)) updateRequirement(indexReq.id, { threshold: Number(T.toPrecision(3)) })
      return
    }
    if (tool === 'box') setDrag({ x0: px, y0: py, x1: px, y1: py, mode: 'box' })
    else if ((e.target as Element).tagName === 'svg' || (e.target as Element).getAttribute('data-bg')) setDrag({ x0: px, y0: py, x1: px, y1: py, mode: 'pan', dom: { x: domX, y: domY } })
  }

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const { px, py } = local(e)
    setCursor({ x: sx.invert(px), y: sy.invert(py) })
    if (!drag) return
    if (drag.mode === 'box') setDrag({ ...drag, x1: px, y1: py })
    else if (drag.dom) {
      const shift = (log: boolean, d: [number, number], range: [number, number], delta: number): [number, number] => {
        const s = makeScale(log, d, range)
        return [s.invert(range[0] - delta), s.invert(range[1] - delta)]
      }
      setZoom({
        x: shift(chart.x.log, drag.dom.x, [M.left, W - M.right], px - drag.x0),
        y: shift(chart.y.log, drag.dom.y, [H - M.bottom, M.top], py - drag.y0),
      })
    }
  }

  const onUp = () => {
    if (drag?.mode === 'box' && Math.abs(drag.x1 - drag.x0) > 6 && Math.abs(drag.y1 - drag.y0) > 6) {
      const xa = sx.invert(Math.min(drag.x0, drag.x1))
      const xb = sx.invert(Math.max(drag.x0, drag.x1))
      const ya = sy.invert(Math.max(drag.y0, drag.y1))
      const yb = sy.invert(Math.min(drag.y0, drag.y1))
      addRequirement({
        id: uid(), kind: 'box', enabled: true, chartId: chart.id,
        x: { expr: chart.x.expr, min: Number(xa.toPrecision(3)), max: Number(xb.toPrecision(3)) },
        y: { expr: chart.y.expr, min: Number(ya.toPrecision(3)), max: Number(yb.toPrecision(3)) },
      })
    }
    setDrag(null)
  }

  const onWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    const { px, py } = local(e)
    const k = e.deltaY > 0 ? 1.15 : 1 / 1.15
    const zoomAxis = (log: boolean, d: [number, number], c: number): [number, number] => {
      if (log) {
        const [a, b] = [Math.log10(d[0]), Math.log10(d[1])]
        const lc = Math.log10(c)
        return [10 ** (lc + (a - lc) * k), 10 ** (lc + (b - lc) * k)]
      }
      return [c + (d[0] - c) * k, c + (d[1] - c) * k]
    }
    setZoom({ x: zoomAxis(chart.x.log, domX, sx.invert(px)), y: zoomAxis(chart.y.log, domY, sy.invert(py)) })
  }

  const xTicks = niceTicks(sx, chart.x.log, domX)
  const yTicks = niceTicks(sy, chart.y.log, domY)
  const order: number[] = []
  const fails: number[] = []
  shapes.forEach((s, i) => {
    if (!s) return
    if (sel.pass[i]) order.push(i)
    else fails.push(i)
  })
  const hovered = hover ? db.materials[hover.i] : null
  const usedGroups = new Set(shapes.filter(Boolean).map((s) => s!.g))

  return (
    <div className="chart-wrap">
      <div ref={wrapRef} className="chart-canvas">
        <svg width={W} height={H} onMouseDown={onDown} onMouseMove={onMove} onMouseUp={onUp}
          onMouseLeave={() => { setCursor(null); setDrag(null) }} onWheel={onWheel}
          style={{ cursor: tool === 'select' ? (drag ? 'grabbing' : 'default') : 'crosshair', userSelect: 'none' }}
          role="img" aria-label={`Gráfico ${exprTitle(chart.y.expr, db)} versus ${exprTitle(chart.x.expr, db)}`}>
          <defs>
            <clipPath id={`clip-${chart.id}`}><rect x={M.left} y={M.top} width={W - M.left - M.right} height={H - M.top - M.bottom} /></clipPath>
          </defs>
          <rect data-bg="1" x={M.left} y={M.top} width={W - M.left - M.right} height={H - M.top - M.bottom} fill="#ffffff" />
          <g stroke="#eef0f3">
            {xTicks.map((t) => <line key={`gx${t}`} x1={sx(t)} x2={sx(t)} y1={M.top} y2={H - M.bottom} />)}
            {yTicks.map((t) => <line key={`gy${t}`} y1={sy(t)} y2={sy(t)} x1={M.left} x2={W - M.right} />)}
          </g>
          <g clipPath={`url(#clip-${chart.id})`} style={{ pointerEvents: tool === 'select' ? 'auto' : 'none' }}>
            {envelopes.map((e) => (
              <path key={e.g} d={e.d} fill={groupDef(e.g).color} fillOpacity={0.07} stroke={groupDef(e.g).color} strokeOpacity={0.45} strokeWidth={1} pointerEvents="none" />
            ))}
            {!hideFailed && fails.map((i) => {
              const s = shapes[i]!
              return <ellipse key={i} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill="#c7ccd4" fillOpacity={0.35} stroke="#b4bac4" strokeOpacity={0.5}
                onMouseEnter={() => setHover({ i, px: s.cx, py: s.cy })} onMouseLeave={() => setHover(null)}
                onClick={() => select(db.materials[i].id)} onDoubleClick={() => openDatasheet(db.materials[i].id)} />
            })}
            {order.map((i) => {
              const s = shapes[i]!
              const c = groupDef(s.g).color
              return <ellipse key={i} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={c} fillOpacity={0.45} stroke={c} strokeOpacity={0.9} strokeWidth={0.8}
                onMouseEnter={() => setHover({ i, px: s.cx, py: s.cy })} onMouseLeave={() => setHover(null)}
                onClick={() => select(db.materials[i].id)} onDoubleClick={() => openDatasheet(db.materials[i].id)} />
            })}
            {selIdx >= 0 && shapes[selIdx] && (
              <ellipse cx={shapes[selIdx]!.cx} cy={shapes[selIdx]!.cy} rx={shapes[selIdx]!.rx + 3} ry={shapes[selIdx]!.ry + 3} fill="none" stroke="#111827" strokeWidth={2} pointerEvents="none" />
            )}
            {indexPath && <path d={indexPath} fill="none" stroke="#e0552b" strokeWidth={2} strokeDasharray="7 4" pointerEvents="none" />}
            {boxes.map((b) => {
              if (b.x.expr !== chart.x.expr || b.y.expr !== chart.y.expr) return null
              const x0 = sx(b.x.min), x1 = sx(b.x.max), y0 = sy(b.y.max), y1 = sy(b.y.min)
              return <rect key={b.id} x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="#e0552b" fillOpacity={0.05} stroke="#e0552b" strokeDasharray="5 4" strokeOpacity={b.enabled ? 1 : 0.3} pointerEvents="none" />
            })}
            {[...labelSet].map((i) => {
              const s = shapes[i]
              if (!s) return null
              const name = db.materials[i].name
              const text = name.length > 34 ? `${name.slice(0, 33)}…` : name
              return (
                <g key={`l${i}`} pointerEvents="none">
                  <rect x={s.cx + s.rx + 4} y={s.cy - 10} width={text.length * 6.3 + 10} height={18} rx={4} fill={i === selIdx ? '#111827' : '#ffffff'} stroke="#c9ced6" />
                  <text x={s.cx + s.rx + 9} y={s.cy + 3} fontSize={11} fill={i === selIdx ? '#ffffff' : '#1c2330'}>{text}</text>
                </g>
              )
            })}
          </g>
          {drag?.mode === 'box' && (
            <rect x={Math.min(drag.x0, drag.x1)} y={Math.min(drag.y0, drag.y1)} width={Math.abs(drag.x1 - drag.x0)} height={Math.abs(drag.y1 - drag.y0)} fill="#2457c5" fillOpacity={0.08} stroke="#2457c5" strokeDasharray="4 3" />
          )}
          <path d={`M${M.left} ${M.top}V${H - M.bottom}H${W - M.right}`} fill="none" stroke="#8b94a3" />
          <g fontSize={11} fill="#4d5664">
            {xTicks.map((t) => <text key={`tx${t}`} x={sx(t)} y={H - M.bottom + 16} textAnchor="middle">{tickLabel(t)}</text>)}
            {yTicks.map((t) => <text key={`ty${t}`} x={M.left - 8} y={sy(t) + 4} textAnchor="end">{tickLabel(t)}</text>)}
          </g>
          <text x={(M.left + W - M.right) / 2} y={H - 12} textAnchor="middle" fontSize={13} fill="#1c2330">{chart.x.title || exprTitle(chart.x.expr, db)}</text>
          <text transform={`translate(18 ${(M.top + H - M.bottom) / 2}) rotate(-90)`} textAnchor="middle" fontSize={13} fill="#1c2330">{chart.y.title || exprTitle(chart.y.expr, db)}</text>
        </svg>
        {hovered && hover && (
          <div className="tooltip" style={{ left: Math.min(hover.px + 12, W - 240), top: Math.max(hover.py - 54, 4) }}>
            <b>{hovered.name}</b>
            <span>x: {fmt(xs[hover.i]?.lo)} – {fmt(xs[hover.i]?.hi)}</span>
            <span>y: {fmt(ys[hover.i]?.lo)} – {fmt(ys[hover.i]?.hi)}</span>
            {sel.rankValues && <span>índice: {fmt(sel.rankValues[hover.i]?.mid)}</span>}
          </div>
        )}
      </div>
      <div className="chart-foot">
        <div className="legend">
          {groups.filter((g) => usedGroups.has(g.id)).map((g) => (
            <span key={g.id}><i style={{ background: g.color }} />{g.label}</span>
          ))}
        </div>
        <span className="muted">
          {tool === 'index' && (indexDrawable ? 'Clique no gráfico para posicionar a linha do índice' : 'A linha de índice precisa de eixos com as propriedades do índice')}
          {tool === 'box' && 'Arraste para criar uma caixa de seleção'}
          {tool === 'select' && cursor && `X = ${fmt(cursor.x)}   Y = ${fmt(cursor.y)}`}
        </span>
        {zoom && <button className="link" onClick={() => setZoom(null)}>Autoescala</button>}
      </div>
    </div>
  )
}

import { groups } from '../core/labels'

/**
 * Salva o gráfico atual como PNG (2× a resolução da tela), com fundo branco e legenda.
 * Copia o SVG da tela, tira os elementos só de interação e desenha num canvas.
 */
export async function saveChartPng(svgId: string, fileName: string) {
  const src = document.getElementById(svgId) as SVGSVGElement | null
  if (!src) return
  const clone = src.cloneNode(true) as SVGSVGElement
  clone.querySelectorAll('[data-export="skip"]').forEach((n) => n.remove())
  const w = Number(src.getAttribute('width'))
  const h = Number(src.getAttribute('height'))

  // Legenda das famílias embaixo do gráfico.
  const ns = 'http://www.w3.org/2000/svg'
  const legend = document.createElementNS(ns, 'g')
  let x = 70
  let y = h + 18
  for (const g of groups.filter((g) => src.querySelector(`ellipse[fill="${g.color}"]`))) {
    const width = g.label.length * 6.6 + 30
    if (x + width > w - 10) { x = 70; y += 20 }
    const r = document.createElementNS(ns, 'rect')
    r.setAttribute('x', String(x)); r.setAttribute('y', String(y - 9)); r.setAttribute('width', '10'); r.setAttribute('height', '10')
    r.setAttribute('rx', '2'); r.setAttribute('fill', g.color)
    const t = document.createElementNS(ns, 'text')
    t.setAttribute('x', String(x + 15)); t.setAttribute('y', String(y)); t.setAttribute('font-size', '11'); t.setAttribute('fill', '#3a4250')
    t.textContent = g.label
    legend.append(r, t)
    x += width
  }
  const totalH = y + 14
  clone.appendChild(legend)
  clone.setAttribute('height', String(totalH))
  clone.setAttribute('viewBox', `0 0 ${w} ${totalH}`)
  const bg = document.createElementNS(ns, 'rect')
  bg.setAttribute('width', '100%'); bg.setAttribute('height', '100%'); bg.setAttribute('fill', '#ffffff')
  clone.insertBefore(bg, clone.firstChild)

  const xml = new XMLSerializer().serializeToString(clone)
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }))
  const img = new Image()
  await new Promise<void>((ok, fail) => { img.onload = () => ok(); img.onerror = () => fail(new Error('svg')); img.src = url })
  const scale = 2
  const canvas = document.createElement('canvas')
  canvas.width = w * scale
  canvas.height = totalH * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  ctx.drawImage(img, 0, 0)
  URL.revokeObjectURL(url)
  canvas.toBlob((blob) => {
    if (!blob) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = fileName
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }, 'image/png')
}

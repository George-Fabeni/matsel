// Converte a planilha exportada do EduPack para o formato de dados do MatSel.
// Uso: node scripts/convert-xlsx.mjs <planilha.xlsx> [saida.json]
// O formato de saída é o mesmo que qualquer outra fonte de dados deve produzir
// (ver src/core/types.ts → Dataset), por isso trocar de base é só trocar o arquivo.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import XLSX from 'xlsx'
import catalog from './catalog.json' with { type: 'json' }

const [, , input, output = 'public/data/dataset.json'] = process.argv
if (!input) {
  console.error('Uso: node scripts/convert-xlsx.mjs <planilha.xlsx> [saida.json]')
  process.exit(1)
}

const wb = XLSX.read(readFileSync(input), { type: 'buffer' })
const sheet = wb.Sheets['Propriedades'] ?? wb.Sheets[wb.SheetNames[0]]
const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null })
const header = rows[0].map((h) => String(h ?? '').trim())

const col = (name) => header.findIndex((h) => h.toLowerCase() === name.toLowerCase())
const iName = col('Material')
const iFam = col('Familia') >= 0 ? col('Familia') : col('Família')
const iCls = col('Classe')

const props = []
const unknown = []
const bases = new Set(header.filter((h) => / - (min|max)$/.test(h)).map((h) => h.replace(/ - (min|max)$/, '')))
for (const base of bases) {
  const def = catalog.find((c) => c.header === base)
  const iMin = header.indexOf(`${base} - min`)
  const iMax = header.indexOf(`${base} - max`)
  if (def) props.push({ ...def, iMin, iMax })
  else unknown.push(base)
}
if (unknown.length) console.warn('Propriedades sem entrada no catálogo (ignoradas):', unknown)

const num = (v) => (v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
const materials = []
for (let r = 1; r < rows.length; r++) {
  const row = rows[r]
  if (!row || !row[iName]) continue
  const v = props.map((p) => {
    const lo = num(row[p.iMin])
    const hi = num(row[p.iMax])
    if (lo === null && hi === null) return null
    return [lo ?? hi, hi ?? lo]
  })
  materials.push({
    id: `m${r}`,
    name: String(row[iName]).trim(),
    family: String(row[iFam] ?? 'Outros').trim(),
    class: String(row[iCls] ?? 'Outros').trim(),
    v,
  })
}

const dataset = {
  meta: {
    name: 'EduPack 2020 Level 3',
    source: 'Ansys Granta EduPack 2020 (uso educacional/pessoal; não redistribuir)',
    createdAt: new Date().toISOString(),
  },
  properties: props.map(({ iMin, iMax, header, ...p }) => ({ ...p, sourceName: header })),
  materials,
}
mkdirSync(dirname(output), { recursive: true })
writeFileSync(output, JSON.stringify(dataset))
const fams = {}
for (const m of materials) fams[`${m.family} / ${m.class}`] = (fams[`${m.family} / ${m.class}`] ?? 0) + 1
console.log(`${materials.length} materiais, ${props.length} propriedades → ${output}`)
console.log(fams)

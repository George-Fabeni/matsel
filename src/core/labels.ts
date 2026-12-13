import type { MaterialRecord } from './types'

const familyPt: Record<string, string> = {
  'Ceramics and glasses': 'Cerâmicas e vidros',
  'Fibers and particulates': 'Fibras e particulados',
  'Hybrids: composites, foams, honeycombs, natural materials': 'Híbridos',
  'Liquids and gases': 'Líquidos e gases',
  'Magnetic materials': 'Materiais magnéticos',
  'Metals and alloys': 'Metais e ligas',
  'Polymers: plastics, elastomers': 'Polímeros',
}

const classPt: Record<string, string> = {
  'Glass ceramics': 'Vitrocerâmicas',
  Glasses: 'Vidros',
  'Non-technical ceramics': 'Cerâmicas não técnicas',
  'Technical ceramics': 'Cerâmicas técnicas',
  'Ceramic and glass fibers': 'Fibras cerâmicas e de vidro',
  'Ceramic particulates': 'Particulados cerâmicos',
  'Metal fibers': 'Fibras metálicas',
  'Natural fibers': 'Fibras naturais',
  'Polymer fibers': 'Fibras poliméricas',
  Composites: 'Compósitos',
  Foams: 'Espumas',
  Honeycombs: 'Colmeias (honeycombs)',
  'Natural materials': 'Materiais naturais',
  'PCB laminates': 'Laminados de PCI',
  'Liquids and gases': 'Líquidos e gases',
  'Magnetic materials': 'Materiais magnéticos',
  Ferrous: 'Ferrosos',
  'Non-ferrous': 'Não ferrosos',
  'Other metals': 'Outros metais',
  'Precious metal alloys': 'Ligas de metais preciosos',
  'Rare earth metals': 'Terras raras',
  'Refractory alloys': 'Ligas refratárias',
  Elastomers: 'Elastômeros',
  'Plastics - Thermoplastics': 'Termoplásticos',
  'Plastics - Thermosets': 'Termofixos',
}

export const familyLabel = (f: string) => familyPt[f] ?? f
export const classLabel = (c: string) => classPt[c] ?? c

/**
 * Grupos usados para cor e envoltórias nos gráficos, no espírito dos gráficos de Ashby:
 * metais, cerâmicas, compósitos, espumas, naturais, polímeros, elastômeros…
 */
export interface GroupDef {
  id: string
  label: string
  color: string
}

export const groups: GroupDef[] = [
  { id: 'metals', label: 'Metais e ligas', color: '#3b6fd8' },
  { id: 'ceramics', label: 'Cerâmicas técnicas', color: '#d9822b' },
  { id: 'glasses', label: 'Vidros e cerâmicas não técnicas', color: '#b8962e' },
  { id: 'composites', label: 'Compósitos', color: '#8a55d6' },
  { id: 'polymers', label: 'Polímeros', color: '#2e9e6b' },
  { id: 'elastomers', label: 'Elastômeros', color: '#2aa6b8' },
  { id: 'foams', label: 'Espumas e colmeias', color: '#c2477a' },
  { id: 'natural', label: 'Materiais naturais', color: '#8c6d3f' },
  { id: 'fibers', label: 'Fibras e particulados', color: '#6b7a8f' },
  { id: 'magnetic', label: 'Materiais magnéticos', color: '#4a5a9c' },
  { id: 'fluids', label: 'Líquidos e gases', color: '#7fa7c9' },
]

const groupById = new Map(groups.map((g) => [g.id, g]))

export function groupOf(m: MaterialRecord): string {
  switch (m.class) {
    case 'Technical ceramics':
      return 'ceramics'
    case 'Glass ceramics':
    case 'Glasses':
    case 'Non-technical ceramics':
      return 'glasses'
    case 'Composites':
    case 'PCB laminates':
      return 'composites'
    case 'Foams':
    case 'Honeycombs':
      return 'foams'
    case 'Natural materials':
      return 'natural'
    case 'Elastomers':
      return 'elastomers'
    case 'Plastics - Thermoplastics':
    case 'Plastics - Thermosets':
      return 'polymers'
    case 'Magnetic materials':
      return 'magnetic'
    case 'Liquids and gases':
      return 'fluids'
  }
  if (m.family === 'Metals and alloys') return 'metals'
  if (m.family === 'Fibers and particulates') return 'fibers'
  return 'fibers'
}

export const groupDef = (id: string) => groupById.get(id) ?? groups[groups.length - 1]

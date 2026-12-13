import type { ComponentType } from 'react'
import { SelectionView } from './selection/SelectionView'
import { ExploreView } from './explore/ExploreView'
import { CompareView } from './compare/CompareView'
import { CalcView } from './calc/CalcView'
import { EcoView } from './eco/EcoView'

/**
 * Cada funcionalidade do app é um módulo. Para criar uma nova:
 * 1. crie uma pasta em src/modules/<nome> com um componente de tela;
 * 2. registre-o aqui com um ícone (nome de src/components/Icon.tsx).
 * O trilho lateral e a navegação são montados a partir desta lista.
 */
export interface AppModule {
  id: string
  label: string
  icon: string
  View: ComponentType
}

export const modules: AppModule[] = [
  { id: 'explore', label: 'Explorar', icon: 'explore', View: ExploreView },
  { id: 'selection', label: 'Seleção', icon: 'selection', View: SelectionView },
  { id: 'compare', label: 'Comparar', icon: 'compare', View: CompareView },
  { id: 'calc', label: 'Cálculos', icon: 'calc', View: CalcView },
  { id: 'eco', label: 'Eco', icon: 'eco', View: EcoView },
]

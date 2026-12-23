import type { Composicao, Sistema } from './api'

/**
 * Composições nominais (meio da faixa usual de norma AISI/SAE, UNS e AA), em % em massa.
 * Servem de ponto de partida quando a ficha não tem composição. São aproximadas: confira na norma ou no certificado.
 */
export interface Nominal { id: string; sistema: Sistema; w: Composicao }

const aco = (id: string, w: Composicao): Nominal => ({ id, sistema: 'aco', w })
const al = (id: string, w: Composicao): Nominal => ({ id, sistema: 'al', w })

export const nominais: Nominal[] = [
  aco('1045', { C: 0.46, Mn: 0.75, P: 0.02, S: 0.025 }),
  aco('A36', { C: 0.2, Mn: 0.8, Si: 0.2, P: 0.02, S: 0.025 }),
  aco('22MnB5', { C: 0.23, Mn: 1.2, Si: 0.25, Cr: 0.2, Ti: 0.03, B: 0.003 }),
  aco('304L', { C: 0.02, Cr: 18.5, Ni: 9.5, Mn: 1.2, Si: 0.5, P: 0.03, S: 0.01, N: 0.06 }),
  aco('304', { C: 0.05, Cr: 18.5, Ni: 9, Mn: 1.2, Si: 0.5, P: 0.03, S: 0.01, N: 0.06 }),
  aco('310', { C: 0.1, Cr: 25, Ni: 20.5, Mn: 1.2, Si: 0.7, P: 0.03, S: 0.01 }),
  aco('316L', { C: 0.02, Cr: 17, Ni: 11.5, Mo: 2.2, Mn: 1.2, Si: 0.5, P: 0.03, S: 0.01, N: 0.05 }),
  aco('316', { C: 0.05, Cr: 17, Ni: 11.5, Mo: 2.2, Mn: 1.2, Si: 0.5, P: 0.03, S: 0.01, N: 0.05 }),
  aco('321', { C: 0.05, Cr: 18, Ni: 10, Ti: 0.4, Mn: 1.2, Si: 0.5 }),
  aco('347', { C: 0.05, Cr: 18, Ni: 10.5, Nb: 0.7, Mn: 1.2, Si: 0.5 }),
  aco('409', { C: 0.02, Cr: 11.2, Ti: 0.2, Mn: 0.5, Si: 0.5 }),
  aco('410', { C: 0.12, Cr: 12.5, Mn: 0.6, Si: 0.5 }),
  aco('420', { C: 0.3, Cr: 13, Mn: 0.6, Si: 0.5 }),
  aco('430', { C: 0.06, Cr: 17, Mn: 0.6, Si: 0.5 }),
  aco('440C', { C: 1.05, Cr: 17, Mo: 0.5, Mn: 0.6, Si: 0.5 }),
  aco('2205', { C: 0.02, Cr: 22.5, Ni: 5.5, Mo: 3.2, Mn: 1.2, Si: 0.5, N: 0.17 }),
  aco('S32750', { C: 0.02, Cr: 25, Ni: 7, Mo: 4, Mn: 0.7, Si: 0.4, N: 0.27 }),
  aco('17-4PH', { C: 0.04, Cr: 16, Ni: 4.2, Cu: 3.5, Nb: 0.3, Mn: 0.6, Si: 0.5 }),
  aco('H13', { C: 0.4, Cr: 5.2, Mo: 1.35, V: 1, Si: 1, Mn: 0.35 }),
  aco('D2', { C: 1.5, Cr: 12, Mo: 0.9, V: 0.8, Mn: 0.4, Si: 0.4 }),
  aco('A2', { C: 1, Cr: 5.1, Mo: 1.1, V: 0.25, Mn: 0.7, Si: 0.3 }),
  aco('O1', { C: 0.95, Mn: 1.2, Cr: 0.5, W: 0.5, Si: 0.3 }),
  aco('S7', { C: 0.5, Cr: 3.25, Mo: 1.5, Mn: 0.5, Si: 0.4 }),
  aco('W1', { C: 1, Mn: 0.25, Si: 0.25 }),
  aco('P20', { C: 0.35, Cr: 1.7, Mo: 0.4, Mn: 0.8, Si: 0.5 }),
  aco('M2', { C: 0.86, W: 6.2, Mo: 5, Cr: 4.2, V: 1.9, Mn: 0.3, Si: 0.3 }),
  al('1100', { Fe: 0.55, Si: 0.15, Cu: 0.12 }),
  al('2024', { Cu: 4.35, Mg: 1.5, Mn: 0.6, Fe: 0.25, Si: 0.25 }),
  al('3003', { Mn: 1.2, Fe: 0.5, Si: 0.3, Cu: 0.12 }),
  al('5052', { Mg: 2.5, Cr: 0.25, Fe: 0.3, Si: 0.15 }),
  al('5083', { Mg: 4.45, Mn: 0.7, Cr: 0.15, Fe: 0.25, Si: 0.2 }),
  al('5086', { Mg: 4, Mn: 0.45, Cr: 0.15, Fe: 0.25, Si: 0.2 }),
  al('5182', { Mg: 4.5, Mn: 0.35, Fe: 0.2, Si: 0.1 }),
  al('6061', { Mg: 1, Si: 0.6, Cu: 0.28, Cr: 0.2, Fe: 0.35, Mn: 0.08 }),
  al('6063', { Mg: 0.7, Si: 0.4, Fe: 0.2 }),
  al('6082', { Si: 1, Mg: 0.9, Mn: 0.7, Fe: 0.3 }),
  al('7050', { Zn: 6.2, Mg: 2.25, Cu: 2.3, Zr: 0.11, Fe: 0.08, Si: 0.06 }),
  al('7075', { Zn: 5.6, Mg: 2.5, Cu: 1.6, Cr: 0.23, Fe: 0.25, Si: 0.2 }),
  al('A356', { Si: 7, Mg: 0.35, Fe: 0.1, Ti: 0.1 }),
  al('356', { Si: 7, Mg: 0.32, Fe: 0.4, Cu: 0.1, Mn: 0.15 }),
  al('319', { Si: 6, Cu: 3.5, Fe: 0.6, Mn: 0.3 }),
  al('380', { Si: 8.5, Cu: 3.5, Fe: 1, Zn: 1 }),
]

/** Procura a designação no nome: "Aluminum, 6061, T6" → 6061; "A356.0" → A356 (e não 356). */
export function nominalDe(nome: string, sistema: Sistema): Nominal | undefined {
  const tokens = nome.toUpperCase().split(/[\s,()/]+/).map((t) => t.replace(/\.0$/, ''))
  return nominais.find((n) => n.sistema === sistema && tokens.includes(n.id.toUpperCase()))
}

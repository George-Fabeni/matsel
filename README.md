# MatSel: seleção de materiais

App de seleção de materiais no estilo dos gráficos de Ashby: base de propriedades,
gráficos com elipses e envoltórias por família, requisitos em funil, índices de desempenho
e cálculos mecânicos.

## Como rodar

```powershell
npm install
npm start
```

`npm start` (ou `Abrir MatSel.cmd`) inicia o app e o servidor de fases; `npm run dev` inicia só o app.
`Abrir MatSel.cmd` roda sem janelas; para encerrar, use `Fechar MatSel.cmd`.
O servidor usa Python: veja `calphad-server/README.md`.

Abra http://localhost:5173. Para gerar uma versão estática: `npm run build` (sai em `dist/`).

## Dados

O app lê `public/data/dataset.json`. Para gerá-lo a partir da planilha exportada do EduPack:

```powershell
node scripts/convert-xlsx.mjs "C:\Users\<você>\Documents\EduPack2020_Level3_propriedades.xlsx"
```

`scripts/catalog.json` mapeia cada coluna da planilha para uma propriedade (chave usada nas
expressões, nome em português, símbolo, unidade e grupo). Coluna nova = linha nova no catálogo.

Os dados do EduPack são licenciados pela Ansys Granta para uso educacional/pessoal.
A pasta `public/data/` está no `.gitignore`: não publique nem distribua esse arquivo.
Para distribuir o app, gere um `dataset.json` a partir de fontes abertas no mesmo formato
(`src/core/types.ts → Dataset`) ou registre outra fonte em `src/core/data/source.ts`.

## Arquitetura

```
src/
  core/                 lógica sem interface (pode ser testada e reaproveitada)
    types.ts            modelo: Dataset, Material, Requirement, ChartDef, Project
    data/source.ts      DataSource (camada de dados trocável) e MaterialDB (consultas)
    expr.ts             expressões (mathjs) avaliadas sobre faixas min–max
    selection.ts        motor de seleção: requisitos → aprovados, funil e ranking
    indices.ts          catálogo de índices de desempenho (componente × restrição × objetivo)
    labels.ts           nomes em português, grupos e cores das famílias
  components/           AshbyChart, PropertySelect, Icon
  modules/              cada funcionalidade é um módulo registrado em registry.tsx
    selection/          painel de requisitos (funil), gráficos, resultados, inspetor, assistente
    explore/            navegação por família/classe, busca e ficha do material
    compare/            comparação lado a lado
    calc/               cálculo e dimensionamento de vigas
    eco/                esboço do módulo ecológico
    fases/              aba Fases da ficha (cliente em core/fases, cálculo em calphad-server/)
  store.ts              estado global (zustand) e salvamento automático do projeto
```

### Acrescentar uma funcionalidade

1. Crie `src/modules/<nome>/<Nome>View.tsx`.
2. Registre em `src/modules/registry.tsx` com um rótulo e um ícone.

### Acrescentar um índice de desempenho

Adicione um caso em `src/core/indices.ts` (`num` = parte a maximizar, `chartY` = eixo sugerido).
O assistente e o painel passam a oferecê-lo sem outra mudança.

## Uso rápido

- **Seleção**: abra o *Assistente* (componente → limites → objetivo → gráfico) ou adicione
  requisitos direto no painel. Cada cartão mostra quantos materiais restam.
- **Gráfico**: roda do mouse = zoom, arrastar = mover, ferramenta ⟋ = clique para posicionar a
  linha do índice, ferramenta ▭ = arraste para criar uma caixa de seleção, engrenagem = eixos
  (aceita expressões como `E^(1/3)/rho`).
- **Projeto**: salvo automaticamente no navegador; *Salvar* exporta um `.matsel.json`.

## Publicar um site

- `npm run build`: gera `dist/` com a base embutida (só para uso pessoal).
- `npm run build:sem-dados`: gera `dist/` sem a base. Quem abrir o site escolhe o arquivo `dataset.json` na primeira visita e ele fica guardado no navegador.
- A pasta `dist` pode ser arrastada para o Netlify Drop (app.netlify.com/drop) ou publicada no GitHub Pages. Os dados da Granta não podem ser redistribuídos: publique a versão sem dados.

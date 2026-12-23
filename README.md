# MatSel: seleção de materiais

App de seleção de materiais no estilo dos gráficos de Ashby. Reúne base de propriedades,
gráficos com envoltórias por família, requisitos em funil, índices de desempenho,
cálculos de viga e previsão de fases de aços e ligas de alumínio.

![Tela de seleção: requisitos à esquerda, gráfico de Ashby com a linha do índice no centro e ficha resumida à direita](docs/prints/selecao.png)

> Os prints usam uma base de demonstração com valores típicos aproximados. O repositório não inclui
> nenhuma base de materiais: veja [Dados](#dados).

## O que o app faz

- **Seleção**: combina limites de propriedade, famílias e índice de desempenho, e mostra quantos materiais restam a cada requisito.
- **Gráficos de Ashby**: qualquer propriedade ou expressão nos eixos, linha do índice, caixa de seleção e exportação em PNG.
- **Assistente**: deduz o índice de desempenho a partir do componente, da restrição e do objetivo.
- **Explorar**: ficha de cada material, com até 43 propriedades em faixa mínimo–máximo.
- **Fases**: equilíbrio, solidificação (Scheil) e microestrutura estimada de aços e ligas de alumínio (CALPHAD).
- **Comparar**: até 6 materiais lado a lado, com o melhor valor destacado.
- **Cálculos**: viga em flexão e dimensionamento dos melhores candidatos.
- **Eco** (em construção): CO₂, energia e água da produção primária dos materiais comparados.

### Assistente

![Assistente na etapa de objetivo, com o índice deduzido e a prévia do ranking](docs/prints/assistente.png)

### Ficha do material

![Ficha do aço 4140 com propriedades agrupadas por tema](docs/prints/ficha.png)

### Fases (CALPHAD)

![Aba Fases do aço 1045, com temperaturas críticas e gráfico de fases por temperatura](docs/prints/fases.png)

### Comparação

![Comparação lado a lado de quatro materiais](docs/prints/comparar.png)

### Cálculos

![Cálculo de viga em flexão e dimensionamento dos candidatos](docs/prints/calculos.png)

## Como rodar

```powershell
npm install
npm start
```

`npm start` (ou `Abrir MatSel.cmd`) inicia o app e o servidor de fases; `npm run dev` inicia só o app.
`Abrir MatSel.cmd` roda sem janelas; para encerrar, use `Fechar MatSel.cmd`.
O lançador foi feito para Windows; em outros sistemas, use `npm run dev`.
O servidor de fases usa Python e é opcional: veja `calphad-server/README.md`.

Abra http://localhost:5173. Para gerar uma versão estática: `npm run build` (sai em `dist/`).

## Dados

O app lê `public/data/dataset.json`. Para gerá-lo a partir da planilha exportada do EduPack:

```powershell
node scripts/convert-xlsx.mjs "C:\Users\<você>\Documents\EduPack2020_Level3_propriedades.xlsx"
```

`scripts/catalog.json` mapeia cada coluna da planilha para uma propriedade (chave usada nas
expressões, nome em português, símbolo, unidade e grupo). Coluna nova = linha nova no catálogo.

A base não vem no repositório. Sem ela, o app abre e pede um arquivo `dataset.json`.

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

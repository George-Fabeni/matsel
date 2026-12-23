# Servidor de fases (CALPHAD)

Servidor local que calcula equilíbrio de fases para a aba **Fases** do MatSel.
Escuta só em `127.0.0.1:8765`; nada sai do computador.

## Instalar do zero

```powershell
cd calphad-server
py -3.12 -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
```

`npm start` (ou `Abrir MatSel.cmd`), na pasta do app, inicia o servidor e a interface juntos.
`Abrir MatSel.cmd` roda sem janelas (log em `.matsel/`); `Fechar MatSel.cmd` encerra os dois.

## Arquivos

- `servidor.py`: rotas, cache em disco (`cache/`) e temperaturas críticas.
- `motor.py`: equilíbrio e Scheil com pycalphad, em processos paralelos.
- `fases.py`: limites das bases, fases incluídas ou excluídas e nomes em português.
- `microestrutura.py`: regras de previsão de microestrutura.
- `tdb_matcalc.py`: converte os TDB da MatCalc, em memória, para a sintaxe do pycalphad.
- `db/`: bases originais, sem alteração.

Ao mudar o cálculo, aumente `VERSAO` em `servidor.py` para descartar o cache antigo.

## Rotas

Composição em % em massa; o elemento base (Fe ou Al) é o balanço.

- `POST /equilibrium` `{sistema: "aco"|"al", composicao: {"C": 0.45}, T: 700, grafita?: false}`
- `POST /step` `{sistema, composicao, Tmin?, Tmax?, passo?, scheil?, grafita?}`: fases × T, críticas, estabilidade, Scheil e microestrutura
- `GET /saude`

## Bases

De https://www.matcalc.at/index.php/databases/open-databases, por E. Povoden-Karadeniz e A. Jacob (TU Wien):
`mc_fe_v2062.tdb` (aços) e `mc_al_v2037.tdb` (alumínio). Licenças ODbL 1.0 (base) e DbCL 1.0 (conteúdo):
uso livre com atribuição; uma base derivada que seja distribuída precisa manter a mesma licença.

## Adaptações para o pycalphad

- Comandos e parâmetros próprios do MatCalc são descartados (HMVA, SE, conjuntos de composição).
- BCC_B2 e GP_MAT saem: dependem de uma ligação ordem-desordem que o conversor não traduz.
  Por isso, aços maraging e PH não mostram a fase B2 (NiAl).
- C15_LAVES (aço) sai: L(FE,NI:MN,SI) = -9·10⁶ J/mol a torna estável em qualquer temperatura.
- TI17AL5SI14 (alumínio) sai: a energia usa GHSERTI onde deveria haver GHSERSI.
- Fases metaestáveis (θ′, β″, η′, carbonetos de revenido) ficam fora do equilíbrio.
- Nos aços com Mn, abaixo de 1250 °C, o S é fixado como MnS e o resto é resolvido sem ele:
  o MnS quase estequiométrico fazia o solver falhar.
- Se uma temperatura não converge, o elemento de menor teor (traço) pode ser omitido; a interface avisa.

## Método

- Cada temperatura é resolvida com duas amostragens e fica a solução de menor energia; as transições são refinadas até ~1 °C.
- Scheil com passo adaptativo; o fim da solidificação é confirmado com o cálculo completo.

## Limites

- Aço: 400 a 1727 °C; C < 0,5 %, Cr < 25 %, Ni < 26 %, Mo < 5 %... Acima disso é extrapolação (a interface avisa).
- Alumínio: otimizada para mais de 90 % de Al em átomos. Li, Ag, Sn, Pb, Bi, Be, V e B não existem na base.
- Equilíbrio sem cinética. Ms por Andrews (ou Eichelman-Hull quando a austenita é inoxidável, com Cr ≥ 15 % e Ni + Mn + 30N ≥ 4) e martensita por Koistinen-Marburger.

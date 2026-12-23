// Inicia o servidor de fases (Python, porta 8765) e o app (Vite, porta 5173) juntos.
//   node scripts/iniciar.mjs            no terminal; Ctrl+C para os dois
//   node scripts/iniciar.mjs --oculto   usado por "Abrir MatSel.cmd": sem janela, registro em .matsel/app.log,
//                                       abre o navegador; para encerrar, "Fechar MatSel.cmd"
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, openSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const servidor = join(raiz, 'calphad-server')
const python = join(servidor, '.venv', 'Scripts', 'python.exe')
const estado = join(raiz, '.matsel')
const pidArq = join(estado, 'pid')
const oculto = process.argv.includes('--oculto')
const URL_APP = 'http://localhost:5173'

const responde = (url) => fetch(url, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok).catch(() => false)
const abrirNavegador = () => {
  if (oculto && !process.env.MATSEL_SEM_NAVEGADOR) spawn('explorer.exe', [URL_APP], { detached: true, stdio: 'ignore' }).unref()
}

if (await responde(URL_APP)) {
  // Segundo duplo clique: o app já está no ar, só mostra a página.
  abrirNavegador()
  console.log(`O MatSel já está aberto em ${URL_APP}`)
  process.exit()
}

let saida = 'inherit'
if (oculto) {
  mkdirSync(estado, { recursive: true })
  writeFileSync(pidArq, String(process.pid))
  const log = openSync(join(estado, 'app.log'), 'w')
  saida = ['ignore', log, log]
}

const filhos = []
if (await responde('http://127.0.0.1:8765/saude')) console.log('Servidor de fases já está no ar.')
else if (existsSync(python)) {
  console.log('Iniciando o servidor de fases (fica pronto em até 30 s)...')
  const p = spawn(python, ['servidor.py'], { cwd: servidor, stdio: saida, windowsHide: true })
  p.on('exit', (c) => c && console.error('O servidor de fases parou. O resto do app continua funcionando.'))
  filhos.push(p)
} else console.warn('Servidor de fases não instalado: veja calphad-server/README.md. A aba "Fases" não vai calcular.')

const vite = spawn(
  process.execPath,
  [join(raiz, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', '5173', '--strictPort'],
  { cwd: raiz, stdio: saida, windowsHide: true },
)
filhos.push(vite)

const parar = () => {
  for (const f of filhos) f.kill()
  if (oculto) rmSync(pidArq, { force: true })
  process.exit()
}
vite.on('exit', parar)
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, parar)

if (oculto) {
  for (let i = 0; i < 40 && !(await responde(URL_APP)); i++) await new Promise((r) => setTimeout(r, 250))
  abrirNavegador()
}

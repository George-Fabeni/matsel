// Encerra o MatSel iniciado sem janela por "Abrir MatSel.cmd" (app, servidor de fases e processos de cálculo).
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const pidArq = join(dirname(fileURLToPath(import.meta.url)), '..', '.matsel', 'pid')
const pid = existsSync(pidArq) ? Number(readFileSync(pidArq, 'utf8')) : 0
if (!Number.isInteger(pid) || pid <= 0) {
  console.log('O MatSel não está aberto.')
  process.exit()
}
// O Windows reaproveita números de processo: confere se este ainda é o nosso antes de encerrar.
const linha = execFileSync('powershell.exe', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`], { encoding: 'utf8', windowsHide: true })
if (linha.includes('iniciar.mjs')) {
  execFileSync('taskkill.exe', ['/F', '/T', '/PID', String(pid)], { stdio: 'ignore', windowsHide: true })
  console.log('MatSel encerrado.')
} else console.log('O MatSel já estava fechado.')
rmSync(pidArq, { force: true })

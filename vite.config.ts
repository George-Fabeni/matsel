import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Caminhos relativos: o site funciona em qualquer endereço (Netlify, GitHub Pages, pasta local).
  base: './',
  // Servidor local de fases (calphad-server): só no uso local, não no site estático.
  server: {
    proxy: { '/api/fases': { target: 'http://127.0.0.1:8765', rewrite: (p) => p.replace(/^\/api\/fases/, '') } },
    watch: { ignored: ['**/calphad-server/**'] },
  },
})

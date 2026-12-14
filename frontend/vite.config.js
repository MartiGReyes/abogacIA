import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
// Use an explicit IPv4 address: localhost may reach a different IPv6 listener on Windows/WSL.
// Keep 5173 as the default for existing integrations; --port 5174 overrides it.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.LEXI_N8N_URL || 'http://localhost:5678'
  const webhook = env.LEXI_N8N_PATH || '/webhook/orientacion-legal'
  return {
  // El panel comparte dominio con el sitio en producción (/admin): sus archivos van en /admin-assets.
  build: mode === 'admin' ? { outDir: 'dist-admin', assetsDir: 'admin-assets', rollupOptions: { input: 'admin.html' } } : {},
  plugins: [react(), tailwindcss(), ...(mode === 'admin' ? [{
    name: 'admin-entry',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url?.split('?')[0] === '/' || /^\/admin(?:\/|\?|$)/.test(req.url || '')) req.url = '/admin.html'
        next()
      })
    },
  }] : [])],
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: {
    // ABOGACIA_DEV_API_REMOTO=true: probar el frontend local contra un servidor publicado (por ejemplo producción).
    // El proxy se presenta con el dominio del servidor y sin Origin, como una petición del mismo sitio.
    ...(env.ABOGACIA_DEV_API_URL ? { '/api': { target: env.ABOGACIA_DEV_API_URL, timeout: 75000, secure: true,
      changeOrigin: env.ABOGACIA_DEV_API_REMOTO === 'true',
      ...(env.ABOGACIA_DEV_API_REMOTO === 'true' ? { configure: proxy => proxy.on('proxyReq', req => req.removeHeader('origin')) } : {}) } } : {}),
    '/api/lexi/orientacion': {
      target, changeOrigin: true, timeout: 65000, proxyTimeout: 65000,
      rewrite: () => webhook,
    },
  } },
  }
})

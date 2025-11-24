import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), basicSsl()],
  server: {
    host: '0.0.0.0', // 允许外部访问
    proxy: {
      '/api/ollama': {
        target: 'http://localhost:11434',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/ollama/, '/api'),
        secure: false, // 允许不安全的 HTTP 目标
        ws: true, // 支持 WebSocket
        configure: (proxy) => {
          proxy.on('proxyReq', (_proxyReq, req) => {
            console.log('[Ollama Proxy]', req.method, req.url);
          });
          proxy.on('proxyRes', (proxyRes) => {
            console.log('[Ollama Proxy Response]', proxyRes.statusCode);
          });
          proxy.on('error', (err) => {
            console.error('[Ollama Proxy Error]', err);
          });
        },
      },
    },
  },
})

import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// When the API is on another host (VITE_API_BASE), allow it in the page's Content-Security-Policy.
const apiCsp = (base) => ({
  name: 'api-csp',
  transformIndexHtml: (html) => (base ? html.replace("connect-src 'self'", `connect-src 'self' ${new URL(base).origin}`) : html),
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    base: './',
    plugins: [react(), tailwindcss(), apiCsp(process.env.VITE_API_BASE || env.VITE_API_BASE)],
    server: { port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:4321', '/report-assets': 'http://127.0.0.1:4321' } },
    build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 2000 },
  };
});

import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { nimiAppVitePlugin } from '@nimiplatform/app-tools/vite';

export default defineConfig(({ mode }) => ({
  cacheDir: '.vite',
  optimizeDeps: { entries: ['index.html'] },
  plugins: [
    {
      name: 'odd-bureau-web-entry',
      transformIndexHtml: {
        order: 'pre',
        handler: (html: string) => html.replace('/src/main.tsx', '/src/main.web.tsx'),
      },
    },
    nimiAppVitePlugin({
      root: import.meta.dirname,
      env: { ...loadEnv(mode, import.meta.dirname, ''), ...process.env },
      release: mode === 'web-release',
      credentialMode: 'same-origin-cookie',
    }),
    react({ exclude: [/\/node_modules\//, /\/src\/main\.web\.tsx$/] }),
    tailwindcss(),
  ],
  resolve: {
    dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
  },
  build: {
    outDir: 'dist-web',
    emptyOutDir: true,
  },
}));

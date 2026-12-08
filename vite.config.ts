import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { nimiAppVitePlugin } from '@nimiplatform/app-tools/vite';

export default defineConfig({
  base: './',
  cacheDir: '.vite',
  optimizeDeps: { entries: ['index.html'] },
  plugins: [
    nimiAppVitePlugin({ root: import.meta.dirname }),
    react({ exclude: [/\/node_modules\//, /\/src\/main\.tsx$/] }),
    tailwindcss(),
  ],
  resolve: {
    dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
  },
  build: {
    outDir: 'dist/renderer',
    emptyOutDir: true,
  },
});

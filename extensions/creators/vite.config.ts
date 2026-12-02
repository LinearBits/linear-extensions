import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const extensionRoot = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root: extensionRoot,
  publicDir: fileURLToPath(new URL('./public', import.meta.url)),
  plugins: [react()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: fileURLToPath(new URL('./src/tools.tsx', import.meta.url)),
      name: 'LinearBitsCapture',
      formats: ['iife'],
      fileName: () => 'tools.js',
    },
  },
});

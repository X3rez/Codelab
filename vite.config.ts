import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { sandboxRuntime } from './build/sandbox-runtime.ts';

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), sandboxRuntime()],
  resolve: { alias: { '@': file('./src') } },
  worker: { format: 'es', plugins: () => [sandboxRuntime()] },
  // Found up front so the dev server does not reload the page halfway through a session.
  optimizeDeps: {
    include: [
      'typescript',
      'acorn',
      'acorn-walk',
      '@jridgewell/trace-mapping',
      'prettier/standalone',
      ...['babel', 'estree', 'typescript', 'postcss', 'html', 'markdown'].map((name) => `prettier/plugins/${name}`),
    ],
  },
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
  build: {
    target: 'es2023',
    outDir: mode === 'e2e' ? 'dist-e2e' : 'dist',
    chunkSizeWarningLimit: 12_000,
    rolldownOptions: { input: { main: file('./index.html'), preview: file('./preview.html'), ...(mode === 'e2e' && { harness: file('./tests/e2e/harness.html') }) } },
  },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
}));

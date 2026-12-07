import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const reactDir = dirname(require.resolve('react/package.json'));
const reactDomDir = dirname(require.resolve('react-dom/package.json'));
const runtimeDistDir = dirname(fileURLToPath(import.meta.resolve('@linearbits/runtime')));

export default defineConfig({
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: [
      {
        find: '@linear-anim/animations/manifest.json',
        replacement: resolve(root, 'stubs/manifest.json'),
      },
      {
        find: /^@linear-anim\/animations$/,
        replacement: resolve(root, 'stubs/anim-animations.ts'),
      },
      {
        find: /^@linear-anim\/runtime$/,
        replacement: resolve(runtimeDistDir, 'index.js'),
      },
      {
        find: /^@linear-anim\/runtime\/(.*)$/,
        replacement: `${runtimeDistDir}/$1.js`,
      },
      { find: /^react$/, replacement: reactDir },
      { find: /^react-dom$/, replacement: reactDomDir },
    ],
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    server: {
      deps: {
        inline: [/@linearbits\//],
      },
    },
  },
});

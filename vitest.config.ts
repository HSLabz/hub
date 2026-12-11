import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '#shared': resolve(rootDir, 'shared'),
      '#server': resolve(rootDir, 'server'),
      '~': rootDir,
      '@': rootDir,
      'nitropack/runtime': resolve(rootDir, 'tests/mocks/nitropack-runtime.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});

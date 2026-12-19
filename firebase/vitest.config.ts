import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      // The tests run the app's own chat code, with this folder's Firebase (rules-unit-testing
      // needs version 12 on Node 22; the app has 13).
      '@': here('../app/src'),
      'firebase/firestore': here('./node_modules/firebase/firestore/dist/index.mjs'),
    },
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // The files share one emulator database and clear it between tests.
    fileParallelism: false,
  },
});

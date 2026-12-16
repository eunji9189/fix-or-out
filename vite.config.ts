import { defineConfig } from 'vitest/config';
import { fontSubsetPlugin } from './tools/fontSubsetPlugin';

export default defineConfig({
  base: './',
  plugins: [fontSubsetPlugin()],
  build: { chunkSizeWarningLimit: 2000 },
  test: { include: ['src/tests/**/*.test.ts'] },
});

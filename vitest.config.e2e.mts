import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    setupFiles: ['dotenv/config'], // Loads DATABASE_URL from .env
    include: ['test/**/*.e2e-spec.ts'],
  },
});

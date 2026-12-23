import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    cache: 'shared',
    root: './',
    ignore: ['.next/', 'node_modules/'],
    include: ['**/*.{test,spec}.{ts,tsx}', '**/__tests__/**/*.{ts,tsx}'],
    setupFiles: ['<rootDir>/src/test/setup.ts'],
    coverage: {
      reporter: ['text', 'json', 'html'],
      provider: 'v8',
      exclude: ['node_modules/', '.next/', 'src/test/']
    }
  }
})
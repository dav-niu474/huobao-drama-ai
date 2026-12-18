import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
  resolve: {
    alias: [
      { find: /^@starstage\/agent-core\/crew$/, replacement: resolve(__dirname, 'packages/agent-core/src/agents/crew.ts') },
      { find: /^@starstage\/agent-core\/providers$/, replacement: resolve(__dirname, 'packages/agent-core/src/providers.ts') },
      { find: /^@starstage\/agent-core$/, replacement: resolve(__dirname, 'packages/agent-core/src/index.ts') },
      { find: /^@\/(.*)$/, replacement: resolve(__dirname, 'src/$1') },
    ],
  },
})

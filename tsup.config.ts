import { defineConfig } from 'tsup'

export default defineConfig([
  {
    entry: { main: 'electron/main.ts' },
    format: ['esm'],
    target: 'node24',
    outDir: 'dist-electron',
    clean: false,
    external: [
      'electron',
      'node:sqlite',
      '@microsoft/copilot-sdk',
      '@huggingface/transformers',
    ],
  },
  {
    entry: { preload: 'electron/preload.ts' },
    format: ['cjs'],
    target: 'node24',
    outDir: 'dist-electron',
    clean: false,
    external: ['electron'],
    outExtension: () => ({ js: '.cjs' }),
  },
])

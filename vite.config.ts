import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { defineConfig } from 'vitest/config';

let outDir = '';

// base is relative so the build can be served from any sub-path of GitHub
// Pages.
export default defineConfig({
  base: './',
  build: { target: 'es2022', outDir: 'dist', assetsInlineLimit: 0 },
  plugins: [{
    // GitHub Pages sends models uncompressed. Not named .gz: some servers would unpack that themselves.
    name: 'pack-models',
    apply: 'build',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
    closeBundle() {
      const models = join(outDir, 'assets/models');
      for (const file of readdirSync(models)) {
        if (file.endsWith('.glb')) writeFileSync(join(models, `${file}z`), gzipSync(readFileSync(join(models, file)), { level: 9 }));
      }
    },
  }],
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});

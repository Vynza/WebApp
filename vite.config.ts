import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react(), {
    name: 'vynza-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter(name => name.startsWith('assets/') && /\.(js|css)$/.test(name));
      const shell = ['/', ...files.map(file => '/' + file)];
      const worker = readFileSync('src/worker.js', 'utf8');
      const version = createHash('sha256').update(JSON.stringify(shell)).update(worker)
        .update(readFileSync('index.html')).digest('hex').slice(0,16);
      this.emitFile({ type: 'asset', fileName: 'sw.js',
        source: 'const shell = ' + JSON.stringify(shell) + '; const version = "vynza-shell-' + version + '";\n' + worker });
    },
  }],
  server: {
    port: 3000,
  },
});

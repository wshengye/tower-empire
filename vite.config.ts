import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { UPDATES } from './src/data/updates';

declare const process: { env: Record<string, string | undefined> };

/** Publishes the latest update notes as version.json, so games left open can spot a new version. */
function versionFile(): Plugin {
  const body = () => JSON.stringify({ latest: UPDATES[0]?.id ?? 0, updates: UPDATES.slice(0, 5) });
  return {
    name: 'version-file',
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: body() }); },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req as { url?: string }).url ?? '';
        if (!url.split('?')[0].endsWith('/version.json')) return next();
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(body());
      });
    },
  };
}

export default defineConfig({
  // GitHub Pages serves the game from /<repo-name>/; the deploy workflow sets BASE_PATH.
  base: process.env.BASE_PATH || '/',
  plugins: [preact(), versionFile()],
  server: { host: true },
  test: { environment: 'node', include: ['src/**/*.test.ts'], setupFiles: ['src/sim/testSetup.ts'] },
} as any);

import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'pawket',
    entrypoint: './index.js',
    compatibilityDate: '2026-11-01',
    env: {
      // Waiting Apple Pay payments; cf deploy creates the namespace on the first deploy
      INBOX: bindings.kv(),
    },
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
  },
});

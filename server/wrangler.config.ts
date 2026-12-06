import { defineWranglerConfig } from 'wrangler/experimental-config';

// The PWA, built by `npm run web:build` in the project root
export default defineWranglerConfig({
  assetsDirectory: '../dist',
});

import { defineConfig } from 'vite';
import { apiMiddleware } from './src/server/api.js';

// index.html's og:image wants an absolute URL; Netlify's build passes its $URL as VITE_SITE_URL. Anywhere
// else (dev, a local build) it's unset, so default it to '' for a relative /og.png and no placeholder warning.
process.env.VITE_SITE_URL ??= '';

export default defineConfig({
  plugins: [{
    name: 'ondeck-api',
    // the hub runs inside vite's dev server, so `yarn dev` is the whole thing
    configureServer(server) { if (process.env.VITE_DEMO !== '1') server.middlewares.use(apiMiddleware()); },
  }],
  // the report renderer is loaded lazily; pre-bundling it keeps vite from reloading the page the first time a report opens
  optimizeDeps: { include: ['three', 'markdown-it', 'katex', '@mdit/plugin-footnote', '@mdit/plugin-tasklist', '@mdit/plugin-katex', '@mdit/plugin-alert'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});

import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';
import { version } from './package.json';

const src = (dir = '') => path.resolve(__dirname, 'src', dir);

/**
 * Décodeurs d'images, tables de caractères et polices qu'un PDF peut demander à la lecture, par exemple
 * une facture scannée ou écrite en chinois. Servis sous /pdf/ avec leur nom d'origine.
 */
function pdfResources(): Plugin {
  const root = path.resolve(__dirname, 'node_modules/pdfjs-dist');
  const files = ['wasm', 'cmaps', 'standard_fonts'].flatMap((folder) =>
    readdirSync(path.join(root, folder)).map((name) => `${folder}/${name}`)
  );
  return {
    name: 'pdf-resources',
    configureServer: ({ middlewares }) => {
      middlewares.use('/pdf', (request, response, next) => {
        const file = files.find((name) => `/${name}` === request.url);
        if (file) response.end(readFileSync(path.join(root, file)));
        else next();
      });
    },
    generateBundle() {
      for (const name of files)
        this.emitFile({
          type: 'asset',
          fileName: `pdf/${name}`,
          source: readFileSync(path.join(root, name)),
        });
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __BUILT_AT__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    pdfResources(),
    VitePWA({
      // « prompt » : c'est l'application qui choisit le moment de la mise à jour (services/pwa/updates.ts)
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Caba Business',
        short_name: 'Caba',
        description: 'Achats, frais de voyage et marges des commerçants qui importent',
        theme_color: '#0c1e33',
        background_color: '#ffffff',
        display: 'standalone',
        scope: '/',
        start_url: '/dashboard',
        lang: 'fr',
        categories: ['business', 'finance', 'productivity'],
        icons: [
          { src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // Fond jusqu'au bord : Android découpe lui-même le rond ou le carré arrondi
          {
            src: '/icons/icon-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        // Appui long sur l'icône : les deux saisies qui se font aussi sans connexion
        shortcuts: [
          { name: 'Nouvelle dépense', short_name: 'Dépense', url: '/expenses/new' },
          { name: 'Nouvel achat', short_name: 'Achat', url: '/purchases/new' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // La lecture des PDF ne se télécharge que le jour où elle sert
        globIgnores: ['**/pdf*', 'pdf/**'],
        // Les réponses de l'API ne sont jamais mises en cache : elles contiennent les données
        // d'un espace de travail et survivraient à la déconnexion sur un appareil partagé.
        navigateFallbackDenylist: [/^\/api\//, /^\/sanctum\//, /^\/health/],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': src(),
      '@modules': src('modules'),
      '@shared': src('shared'),
      '@services': src('services'),
      '@store': src('store'),
      '@components': src('shared/components'),
      '@hooks': src('shared/hooks'),
      '@utils': src('shared/utils'),
      '@types': src('shared/types'),
    },
  },
  server: {
    port: 5173,
    host: '0.0.0.0',
    proxy: {
      '/api': { target: 'http://nginx', changeOrigin: true },
      '/sanctum': { target: 'http://nginx', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          query: ['@tanstack/react-query', 'axios'],
          forms: ['react-hook-form', '@hookform/resolvers', 'zod'],
        },
      },
    },
  },
});

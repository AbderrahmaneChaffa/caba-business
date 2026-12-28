import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';
import { messagesPlugin } from './messagesPlugin';
import { version } from './package.json';

const src = (dir = '') => path.resolve(__dirname, 'src', dir);

/** Fichiers d'une bibliothèque servis tels quels, sous leur nom d'origine. */
function staticFiles(prefix: string, folder: string, files: (root: string) => string[]): Plugin {
  const root = path.resolve(__dirname, 'node_modules', folder);
  const names = files(root);
  return {
    name: `static-${prefix}`,
    configureServer: ({ middlewares }) => {
      middlewares.use(`/${prefix}`, (request, response, next) => {
        const file = names.find((name) => `/${name}` === request.url);
        if (!file) return next();
        if (file.endsWith('.svg')) response.setHeader('Content-Type', 'image/svg+xml');
        response.end(readFileSync(path.join(root, file)));
      });
    },
    generateBundle() {
      for (const name of names)
        this.emitFile({
          type: 'asset',
          fileName: `${prefix}/${name}`,
          source: readFileSync(path.join(root, name)),
        });
    },
  };
}

/**
 * Décodeurs d'images, tables de caractères et polices qu'un PDF peut demander à la lecture, par exemple
 * une facture scannée ou écrite en chinois.
 */
const pdfResources = () =>
  staticFiles('pdf', 'pdfjs-dist', (root) =>
    ['wasm', 'cmaps', 'standard_fonts', 'iccs'].flatMap((folder) =>
      readdirSync(path.join(root, folder)).map((name) => `${folder}/${name}`)
    )
  );

/** Drapeaux des pays et des devises, chargés un par un quand une liste les montre. */
const flags = () =>
  staticFiles('flags', 'country-flag-icons/3x2', (root) =>
    readdirSync(root).filter((name) => /^[A-Z]{2}\.svg$/.test(name))
  );

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __BUILT_AT__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    messagesPlugin(),
    pdfResources(),
    flags(),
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
        // La lecture des PDF ne se télécharge que le jour où elle sert, un drapeau quand il est montré
        globIgnores: ['**/pdf*', 'pdf/**', 'flags/**'],
        runtimeCaching: [
          {
            urlPattern: /\/flags\/[A-Z]{2}\.svg$/,
            handler: 'CacheFirst',
            options: { cacheName: 'flags', expiration: { maxEntries: 300 } },
          },
        ],
        // Les réponses de l'API ne sont jamais mises en cache : elles contiennent les données
        // d'un espace de travail et survivraient à la déconnexion sur un appareil partagé.
        navigateFallbackDenylist: [/^\/api\//, /^\/sanctum\//, /^\/health/, /^\/media\//],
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
      '/media': { target: 'http://nginx', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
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

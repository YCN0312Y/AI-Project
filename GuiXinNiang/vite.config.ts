import { defineConfig, Plugin } from 'vite';

/**
 * Strips developer-only UI blocks (浏览地图 / 补光 / 测试撤离) from index.html
 * during production builds (`npm run build`), while keeping them intact in `npm run dev`.
 */
function stripDevOnlyHtml(): Plugin {
  return {
    name: 'strip-dev-only-html',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(/<!--\s*DEV_ONLY_START\s*-->[\s\S]*?<!--\s*DEV_ONLY_END\s*-->/g, '');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [stripDevOnlyHtml()],
  build: {
    target: 'es2020',
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});

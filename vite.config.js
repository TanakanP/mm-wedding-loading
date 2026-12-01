import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0, // keep fonts/svg as cacheable files
    chunkSizeWarningLimit: 800, // three.js is ~145 kB gzipped, loaded once and cached
    rollupOptions: { output: { manualChunks: id => (/node_modules\/(three|postprocessing)\//.test(id) ? 'three' : undefined) } }, // GPU libs cached separately
  },
});

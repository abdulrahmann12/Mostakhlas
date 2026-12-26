import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// "link" mode builds one HTML file that runs without the server, for sharing the demo.
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'link' ? [viteSingleFile()] : [])],
  server: { fs: { allow: ['..'] } },
  build: { outDir: mode === 'link' ? '../dist-link' : '../dist', emptyOutDir: true, chunkSizeWarningLimit: 2000 },
}));

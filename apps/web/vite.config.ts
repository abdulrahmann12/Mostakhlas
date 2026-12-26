import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The target is an object on purpose: it keeps the browser's own Host header, which the API compares with Origin.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': { target: `http://localhost:${process.env.PORT || 4000}` } } },
});

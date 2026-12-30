import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode, command }) => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const { PORT } = command === 'serve' && mode !== 'test' ? loadEnv(mode, root, 'PORT') : {};
  return {
    plugins: [react()],
    test: { environment: 'jsdom', setupFiles: ['./test/setup.js'] },
    server: {
      strictPort: true,
      proxy: { '/api': `http://localhost:${PORT || 3000}` },
    },
  };
});

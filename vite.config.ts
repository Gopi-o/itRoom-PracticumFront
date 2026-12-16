import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_API_TARGET || 'https://prof.itroom18.ru';
  const mountedAtApi = target.includes('prof.itroom18.ru');
  const apiProxy = {
    target,
    changeOrigin: true,
    secure: true,
    rewrite: mountedAtApi ? (path: string) => `/api${path}` : undefined,
  };

  return {
    plugins: [vue()],
    server: {
      proxy: {
        '/user': apiProxy,
        '/orders': apiProxy,
        '/driver': apiProxy,
        '/drivers': apiProxy,
        '/vehicles': apiProxy,
        '/mode-transports': apiProxy,
        '/price-list': apiProxy,
        '/articles': apiProxy,
        '/reviews': apiProxy,
        '/fleet': apiProxy,
        '/storage': {
          target,
          changeOrigin: true,
          secure: true,
        },
        '/osrm': {
          target: 'https://router.project-osrm.org',
          changeOrigin: true,
          secure: true,
          rewrite: (path: string) => path.replace(/^\/osrm/, ''),
        },
        '/nominatim': {
          target: 'https://nominatim.openstreetmap.org',
          changeOrigin: true,
          secure: true,
          rewrite: (path: string) => path.replace(/^\/nominatim/, ''),
          headers: { 'User-Agent': 'YastrebLocal/1.0 (order map)' },
        },
      },
    },
  };
});

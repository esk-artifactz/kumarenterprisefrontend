import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const { VITE_API_URL: apiBaseUrl } = loadEnv(mode, process.cwd(), 'VITE_')

  return {
    plugins: [react()],
    server: apiBaseUrl
      ? {
        proxy: {
          '/api': {
            target: new URL(apiBaseUrl).origin,
            changeOrigin: true,
            secure: true,
          },
        },
      }
      : undefined,
  }
})

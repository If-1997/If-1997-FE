import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 방과 게임 상태는 서버 메모리에 있으므로 HTTP와 WebSocket은 같은 서버를 사용한다.
const gameServer = process.env.IF1997_API_TARGET || 'http://localhost:8080'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    proxy: mode === 'market-preview' ? undefined : {
      '/api': {
        target: gameServer,
        changeOrigin: true,
      },
      '/ws': {
        target: gameServer,
        ws: true,
        // 브라우저의 Origin과 같은 Host를 유지한다.
        changeOrigin: false,
      },
    },
  },
}))

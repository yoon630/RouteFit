import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base: './' → 상대 경로 자산. GitHub Pages / Vercel 정적 호스팅 친화.
export default defineConfig({
  plugins: [react()],
  base: './',
})

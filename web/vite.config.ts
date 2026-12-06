import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Vite blocks unrecognized Host headers by default (DNS-rebinding
    // protection) - allow this machine's intranet hostname so the dev
    // server is reachable as bryan-desktop.beastmode.local.net, not just
    // localhost/an IP.
    allowedHosts: ['bryan-desktop.beastmode.local.net'],
  },
})

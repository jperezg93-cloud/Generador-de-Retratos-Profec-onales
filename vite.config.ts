import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { handleApiRequest } from './server/geminiApi.mjs'

function geminiApiPlugin(): Plugin {
  const attachMiddleware = (middlewares: {
    use: (
      fn: (
        req: import('node:http').IncomingMessage,
        res: import('node:http').ServerResponse,
        next: (err?: unknown) => void
      ) => void
    ) => void
  }) => {
    middlewares.use((req, res, next) => {
      if (process.env.RETRATO_CUSTOM_SERVER === '1') {
        next()
        return
      }
      handleApiRequest(req, res)
        .then((handled) => {
          if (!handled) {
            next()
          }
        })
        .catch((err) => {
          next(err)
        })
    })
  }

  return {
    name: 'gemini-server-api',
    configureServer(server) {
      attachMiddleware(server.middlewares)
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares)
    },
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), geminiApiPlugin()],
})

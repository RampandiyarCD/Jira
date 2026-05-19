import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import http from 'node:http'
import https from 'node:https'
import type { Plugin } from 'vite'

/**
 * Dynamic Jira proxy plugin.
 * All requests to /jira-api/* are forwarded to whatever Jira URL the user
 * entered in the Settings page, passed via the X-Jira-Base-URL header.
 * This avoids CORS and requires no .env.local configuration.
 */
function jiraProxyPlugin(): Plugin {
  return {
    name: 'jira-dynamic-proxy',
    configureServer(server) {
      server.middlewares.use('/jira-api', (req, res) => {
        // Handle CORS preflight
        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Jira-Base-URL',
            'Access-Control-Max-Age': '86400',
          })
          res.end()
          return
        }

        const targetBase = req.headers['x-jira-base-url'] as string
        if (!targetBase) {
          res.writeHead(400, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'X-Jira-Base-URL header required' }))
          return
        }

        let targetUrl: URL
        try {
          targetUrl = new URL(targetBase)
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Invalid X-Jira-Base-URL value' }))
          return
        }

        const forwardPath = req.url ?? '/'
        const forwardHeaders: Record<string, string | string[] | undefined> = { ...req.headers }
        // Strip headers that must not be forwarded
        delete forwardHeaders['x-jira-base-url']
        delete forwardHeaders['origin']
        delete forwardHeaders['referer']
        forwardHeaders['host'] = targetUrl.host

        const options: http.RequestOptions = {
          hostname: targetUrl.hostname,
          port: targetUrl.port
            ? Number(targetUrl.port)
            : targetUrl.protocol === 'https:' ? 443 : 80,
          path: forwardPath,
          method: req.method,
          headers: forwardHeaders as http.OutgoingHttpHeaders,
        }

        const protocol = targetUrl.protocol === 'https:' ? https : http
        const proxyReq = protocol.request(options, (proxyRes) => {
          res.writeHead(proxyRes.statusCode ?? 502, {
            ...proxyRes.headers,
            'Access-Control-Allow-Origin': '*',
          })
          proxyRes.pipe(res, { end: true })
        })

        proxyReq.on('error', (err: Error) => {
          console.error('[jira-proxy]', err.message)
          if (!res.headersSent) {
            res.writeHead(502, { 'Content-Type': 'application/json' })
          }
          res.end(JSON.stringify({ error: err.message }))
        })

        req.pipe(proxyReq, { end: true })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    jiraProxyPlugin(),
  ],
  resolve: {
    alias: {
      '@': '/src',
    },
  },
})

/**
 * Vercel Edge Function — thin Jira CORS proxy for production deployments.
 * Set JIRA_BASE_URL in Vercel project environment variables.
 *
 * Deploy: any commit to main with vercel.json present auto-deploys this.
 */
export const config = { runtime: 'edge' }

export default async function handler(req: Request): Promise<Response> {
  const jiraBase = process.env.JIRA_BASE_URL
  if (!jiraBase) {
    return new Response(JSON.stringify({ error: 'JIRA_BASE_URL not configured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const url = new URL(req.url)
  // Strip the /api/proxy prefix and forward the rest to Jira
  const jiraPath = url.pathname.replace(/^\/api\/proxy/, '') + url.search
  const targetUrl = `${jiraBase.replace(/\/$/, '')}${jiraPath}`

  const forwardHeaders = new Headers(req.headers)
  forwardHeaders.set('host', new URL(jiraBase).host)
  forwardHeaders.delete('origin')

  const upstream = await fetch(targetUrl, {
    method: req.method,
    headers: forwardHeaders,
    body: req.method !== 'GET' && req.method !== 'HEAD' ? req.body : undefined,
  })

  const responseHeaders = new Headers(upstream.headers)
  responseHeaders.set('Access-Control-Allow-Origin', '*')
  responseHeaders.set('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
  responseHeaders.set('Access-Control-Allow-Headers', 'Content-Type,Authorization')

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  })
}

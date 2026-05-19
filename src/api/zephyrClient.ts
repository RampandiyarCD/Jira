import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios'
import { useSettingsStore } from '@/store/settingsStore'

let _client: AxiosInstance | null = null
let _onError: ((msg: string) => void) | null = null

export function setZephyrErrorHandler(fn: (msg: string) => void) {
  _onError = fn
}

// ─── JWT Generation ───────────────────────────────────────────────────────────

function base64urlEncode(data: ArrayBuffer | string): string {
  let binary: string
  if (typeof data === 'string') {
    binary = btoa(data)
  } else {
    binary = btoa(String.fromCharCode(...new Uint8Array(data)))
  }
  return binary.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}

/**
 * Generates a JWT token for Zephyr for Jira Cloud.
 *
 * The QSH (query string hash) is SHA-256 of:
 *   HTTP_METHOD&relative_path&sorted_canonical_query_string
 *
 * JWT payload: { sub: accountId, qsh, iss: accessKey, iat, exp }
 * Signed with HMAC-SHA256 using secretKey.
 */
async function generateZephyrJWT(
  method: string,
  relativePath: string,
  queryParams: Record<string, string>,
  accessKey: string,
  secretKey: string,
  accountId: string
): Promise<string> {
  // Build canonical query string (sorted, encoded)
  const sortedKeys = Object.keys(queryParams).sort()
  const canonicalQuery = sortedKeys
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(queryParams[k])}`)
    .join('&')

  const canonicalString = `${method.toUpperCase()}&${relativePath}&${canonicalQuery}`

  // QSH = hex SHA-256 of canonical string
  const qshBuffer = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(canonicalString)
  )
  const qsh = Array.from(new Uint8Array(qshBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')

  const now = Math.floor(Date.now() / 1000)

  const header = base64urlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = base64urlEncode(
    JSON.stringify({ sub: accountId, qsh, iss: accessKey, iat: now, exp: now + 3600 })
  )

  const sigInput = `${header}.${payload}`

  // HMAC-SHA256 sign
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secretKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sigBuffer = await crypto.subtle.sign('HMAC', keyMaterial, new TextEncoder().encode(sigInput))
  const sig = base64urlEncode(sigBuffer)

  return `${sigInput}.${sig}`
}

// ─── Extract query params from axios config ───────────────────────────────────

function extractQueryParams(config: InternalAxiosRequestConfig): Record<string, string> {
  const params: Record<string, string> = {}
  if (!config.params) return params
  for (const [k, v] of Object.entries(config.params as Record<string, unknown>)) {
    if (v !== undefined && v !== null) {
      params[k] = String(v)
    }
  }
  return params
}

// ─── Client factory ───────────────────────────────────────────────────────────

export function getZephyrClient(): AxiosInstance {
  if (_client) return _client

  _client = axios.create({
    baseURL: '/zephyr-api',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    withCredentials: false,
  })

  // Async request interceptor — generates authentication based on product type
  _client.interceptors.request.use(async (config) => {
    const { 
      zephyrAccessKey, 
      zephyrSecretKey, 
      zephyrAccountId, 
      zephyrBaseUrl,
      zephyrProductType 
    } = useSettingsStore.getState()

    const base = (zephyrBaseUrl || 'https://prod-api.zephyr4jiracloud.com/connect').replace(/\/$/, '')
    config.headers['X-Zephyr-Base-URL'] = base
    config.headers['zapiAccessKey'] = zephyrAccessKey

    if (!zephyrAccessKey || !zephyrSecretKey) {
      return config
    }

    // Zephyr Scale (v2 API) uses Bearer token authentication
    if (zephyrProductType === 'zephyr-scale') {
      config.headers['Authorization'] = `Bearer ${zephyrAccessKey}`
      return config
    }

    // Zephyr Squad / Zephyr for Jira Cloud (v1 API) uses JWT authentication
    if (zephyrProductType === 'zephyr-squad') {
      const method = config.method?.toUpperCase() ?? 'GET'
      // QSH uses the path relative to the API base (after /connect), e.g. /public/rest/api/1.0/zql/search
      const relativePath = config.url ?? '/'
      const queryParams = extractQueryParams(config)

      const jwt = await generateZephyrJWT(
        method,
        relativePath,
        queryParams,
        zephyrAccessKey,
        zephyrSecretKey,
        zephyrAccountId
      )
      config.headers['Authorization'] = `JWT ${jwt}`
    }

    return config
  })

  _client.interceptors.response.use(
    (response) => response,
    (error) => {
      const status = error.response?.status
      let message: string
      if (status === 401) {
        message = 'Zephyr authentication failed. Check your Access Key, Secret Key and Account ID.'
        _onError?.(message)
      } else if (status === 403) {
        message = 'Zephyr access denied. Verify your project key and permissions.'
        _onError?.(message)
      } else {
        message =
          error.response?.data?.message ??
          error.message ??
          'Unknown Zephyr API error'
        if (status && status >= 500) _onError?.(message)
      }
      return Promise.reject(new Error(message))
    }
  )

  return _client
}

export function resetZephyrClient() {
  _client = null
}

import axios, { type AxiosInstance } from 'axios'
import { useSettingsStore } from '@/store/settingsStore'

let _client: AxiosInstance | null = null
let _onError: ((msg: string) => void) | null = null

/** Register a toast callback so axios errors surface as notifications */
export function setApiErrorHandler(fn: (msg: string) => void) {
  _onError = fn
}

/** Error subclass that preserves the HTTP status code so downstream catch
 *  blocks can still branch on `err.status` after the interceptor fires. */
export class JiraApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'JiraApiError'
    this.status = status
  }
}

export function getJiraClient(): AxiosInstance {
  if (_client) return _client

  _client = axios.create({
    baseURL: '/jira-api',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    withCredentials: false,
  })

  _client.interceptors.request.use((config) => {
    const { jiraBaseUrl, email, apiToken } = useSettingsStore.getState()
    // Tell the Vite dev proxy which Jira instance to forward to
    config.headers['X-Jira-Base-URL'] = jiraBaseUrl.replace(/\/$/, '')
    config.headers['Authorization'] = `Basic ${btoa(`${email}:${apiToken}`)}`
    return config
  })

  _client.interceptors.response.use(
    (response) => response,
    (error) => {
      const status = error.response?.status as number | undefined
      const url = (error.config?.url as string) || ''
      let message: string

      if (status === 401) {
        const store = useSettingsStore.getState()
        if (store.isConnected) {
          store.setConnected(false)
          _onError?.('Authentication failed. Check your Jira credentials.')
        }
        message = 'Authentication failed. Check your Jira credentials.'
      } else if (status === 403) {
        message = 'Access denied. You do not have permission for this resource.'
        // Suppress toast for endpoints that have their own fallback logic
        const isSilent =
          url.includes('/rest/agile/') ||
          url.includes('/rest/api/3/search') ||
          url.includes('/rest/api/2/search')
        if (!isSilent) {
          _onError?.(message)
        }
      } else if (status === 429) {
        message = 'Rate limit exceeded. Please wait before retrying.'
        _onError?.(message)
      } else {
        message =
          error.response?.data?.errorMessages?.[0] ??
          error.response?.data?.message ??
          error.message ??
          'Unknown Jira API error'
        if (status && status >= 500) {
          _onError?.(message)
        }
      }

      // Preserve HTTP status so downstream catch blocks can check it
      return Promise.reject(new JiraApiError(message, status ?? 0))
    }
  )

  return _client
}

export function resetJiraClient() {
  _client = null
}

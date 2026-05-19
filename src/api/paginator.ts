import { getJiraClient } from './jiraClient'
import type { AxiosRequestConfig } from 'axios'

interface PaginatedResponse<T> {
  values?: T[]
  issues?: T[]
  startAt: number
  maxResults: number
  total: number
}

type FetchFn<T> = (startAt: number, maxResults: number) => Promise<PaginatedResponse<T>>

/**
 * Fetches all pages of a paginated Jira endpoint.
 * Handles both `values` (Agile APIs) and `issues` (Search API) response shapes.
 */
export async function fetchAllPages<T>(
  fetchFn: FetchFn<T>,
  pageSize = 100
): Promise<T[]> {
  const results: T[] = []
  let startAt = 0
  let total = Infinity

  while (startAt < total) {
    const response = await fetchFn(startAt, pageSize)
    const items = response.values ?? response.issues ?? []
    results.push(...(items as T[]))

    total = response.total
    startAt += items.length

    // Guard against infinite loops if API returns 0 items but total > 0
    if (items.length === 0) break
  }

  return results
}

/**
 * Generic GET helper with pagination support for simple array endpoints.
 */
export async function paginatedGet<T>(
  path: string,
  params: Record<string, unknown> = {},
  pageSize = 100
): Promise<T[]> {
  const client = getJiraClient()
  return fetchAllPages<T>(async (startAt, maxResults) => {
    const config: AxiosRequestConfig = {
      params: { ...params, startAt, maxResults },
    }
    const res = await client.get<PaginatedResponse<T>>(path, config)
    return res.data
  }, pageSize)
}

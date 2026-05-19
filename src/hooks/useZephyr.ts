import { useQuery } from '@tanstack/react-query'
import { useSettingsStore } from '@/store/settingsStore'
import {
  getTestExecutionsForIssues,
  getTestCycles,
} from '@/services/zephyrService'
import type { ZephyrTestStats, ZephyrTestCycle } from '@/models'
import { STALE_TIME, GC_TIME } from '@/lib/constants'

function useHasZephyr() {
  const { zephyrAccessKey, zephyrSecretKey, zephyrProjectKey } = useSettingsStore()
  return Boolean(zephyrAccessKey && zephyrSecretKey && zephyrProjectKey)
}

/**
 * Fetches Zephyr test execution stats for a list of Jira issue keys.
 * Returns a map of issueKey → ZephyrTestStats.
 */
export function useZephyrTestStats(issueKeys: string[]) {
  const hasZephyr = useHasZephyr()
  const stableKey = issueKeys.slice().sort().join(',')

  return useQuery<Map<string, ZephyrTestStats>>({
    queryKey: ['zephyrTestStats', stableKey],
    queryFn: async () => {
      const stats = await getTestExecutionsForIssues(issueKeys)
      const map = new Map<string, ZephyrTestStats>()
      for (const s of stats) map.set(s.issueKey, s)
      return map
    },
    enabled: hasZephyr && issueKeys.length > 0,
    staleTime: STALE_TIME,
    gcTime: GC_TIME,
    retry: 1,
  })
}

/**
 * Fetches all test cycles for the configured Zephyr project.
 */
export function useZephyrTestCycles() {
  const hasZephyr = useHasZephyr()
  const { zephyrProjectKey } = useSettingsStore()

  return useQuery<ZephyrTestCycle[]>({
    queryKey: ['zephyrTestCycles', zephyrProjectKey],
    queryFn: () => getTestCycles(zephyrProjectKey ?? ''),
    enabled: hasZephyr && Boolean(zephyrProjectKey),
    staleTime: STALE_TIME,
    gcTime: GC_TIME,
    retry: 1,
  })
}

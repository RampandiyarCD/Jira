import { useState, useEffect } from 'react'
import { getTestExecutionsForIssue } from '@/services/zephyrService'
import { getLinkedTestIssuesForStory } from '@/services/jiraService'
import { useSettingsStore } from '@/store/settingsStore'
import type { JiraIssue } from '@/models'

/**
 * Hook to check if a ticket has Zephyr configuration.
 * Returns true if the ticket has test executions or is linked to test tickets.
 */
export function useTicketZephyrCheck(issue: JiraIssue | null) {
  const [hasZephyr, setHasZephyr] = useState<boolean>(false)
  const [isChecking, setIsChecking] = useState<boolean>(true)
  const zephyrAccessKey = useSettingsStore((s) => s.zephyrAccessKey)
  const zephyrSecretKey = useSettingsStore((s) => s.zephyrSecretKey)

  useEffect(() => {
    if (!issue) {
      setHasZephyr(false)
      setIsChecking(false)
      return
    }

    let cancelled = false
    const checkZephyrConfiguration = async () => {
      setIsChecking(true)
      
      try {
        const issueTypeLower = issue.issueType.toLowerCase()
        const isStoryType = issueTypeLower.includes('story')
        
        // Check 1: Try to get test executions from Zephyr
        if (zephyrAccessKey && zephyrSecretKey) {
          try {
            const executions = await getTestExecutionsForIssue(issue.key)
            if (!cancelled && executions.length > 0) {
              setHasZephyr(true)
              setIsChecking(false)
              return
            }
          } catch (error) {
            // Zephyr call failed, continue to check linked issues
            console.debug('Zephyr check failed, checking linked test issues:', error)
          }
        }
        
        // Check 2: For story types, check if there are linked test tickets
        if (isStoryType) {
          try {
            const testIssues = await getLinkedTestIssuesForStory(issue.key)
            if (!cancelled) {
              setHasZephyr(testIssues.length > 0)
            }
          } catch (error) {
            console.debug('Failed to check linked test issues:', error)
            if (!cancelled) {
              setHasZephyr(false)
            }
          }
        } else {
          // Non-story types without Zephyr executions don't have test configuration
          if (!cancelled) {
            setHasZephyr(false)
          }
        }
      } catch (error) {
        console.error('Error checking Zephyr configuration:', error)
        if (!cancelled) {
          setHasZephyr(false)
        }
      } finally {
        if (!cancelled) {
          setIsChecking(false)
        }
      }
    }

    void checkZephyrConfiguration()

    return () => {
      cancelled = true
    }
  }, [issue, zephyrAccessKey, zephyrSecretKey])

  return { hasZephyr, isChecking }
}

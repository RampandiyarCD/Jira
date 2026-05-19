import { create } from 'zustand'
import type { JiraIssue, Sprint, Epic, JiraUser } from '@/models'

interface DataState {
  issues: JiraIssue[]
  sprints: Sprint[]
  epics: Epic[]
  users: JiraUser[]
  lastFetched: number | null
  setIssues: (issues: JiraIssue[]) => void
  setSprints: (sprints: Sprint[]) => void
  setEpics: (epics: Epic[]) => void
  setUsers: (users: JiraUser[]) => void
  clearData: () => void
}

export const useDataStore = create<DataState>((set) => ({
  issues: [],
  sprints: [],
  epics: [],
  users: [],
  lastFetched: null,
  setIssues: (issues) => set({ issues, lastFetched: Date.now() }),
  setSprints: (sprints) => set({ sprints }),
  setEpics: (epics) => set({ epics }),
  setUsers: (users) => set({ users }),
  clearData: () =>
    set({ issues: [], sprints: [], epics: [], users: [], lastFetched: null }),
}))

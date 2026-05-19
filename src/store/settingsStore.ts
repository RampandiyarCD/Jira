import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface SettingsState {
  jiraBaseUrl: string
  email: string
  apiToken: string
  selectedProjectKey: string
  selectedBoardId: number | null
  selectedBoardType: 'scrum' | 'kanban' | 'simple' | null
  openaiApiKey: string
  isConnected: boolean
  setCredentials: (jiraBaseUrl: string, email: string, apiToken: string) => void
  setProject: (projectKey: string) => void
  setBoard: (boardId: number | null, boardType?: 'scrum' | 'kanban' | 'simple' | null) => void
  setOpenAIKey: (key: string) => void
  setConnected: (connected: boolean) => void
  reset: () => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      jiraBaseUrl: '',
      email: '',
      apiToken: '',
      selectedProjectKey: '',
      selectedBoardId: null,
      selectedBoardType: null,
      openaiApiKey: '',
      isConnected: false,
      setCredentials: (jiraBaseUrl, email, apiToken) =>
        set({ jiraBaseUrl, email, apiToken, isConnected: false }),
      setProject: (projectKey) => set({ selectedProjectKey: projectKey }),
      setBoard: (boardId, boardType) => set({ selectedBoardId: boardId, selectedBoardType: boardType ?? null }),
      setOpenAIKey: (key) => set({ openaiApiKey: key }),
      setConnected: (connected) => set({ isConnected: connected }),
      reset: () =>
        set({
          jiraBaseUrl: '',
          email: '',
          apiToken: '',
          selectedProjectKey: '',
          selectedBoardId: null,
          selectedBoardType: null,
          openaiApiKey: '',
          isConnected: false,
        }),
    }),
    {
      name: 'jira-intelligence-settings',
      partialize: (state) => ({
        jiraBaseUrl: state.jiraBaseUrl,
        email: state.email,
        apiToken: state.apiToken,
        selectedProjectKey: state.selectedProjectKey,
        selectedBoardId: state.selectedBoardId,
        selectedBoardType: state.selectedBoardType,
        openaiApiKey: state.openaiApiKey,
        isConnected: state.isConnected,
      }),
    }
  )
)

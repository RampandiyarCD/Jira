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
  zephyrAccessKey: string
  zephyrSecretKey: string
  zephyrAccountId: string
  zephyrBaseUrl: string
  zephyrProjectKey: string
  zephyrProductType: 'zephyr-scale' | 'zephyr-squad' | ''
  setCredentials: (jiraBaseUrl: string, email: string, apiToken: string) => void
  setProject: (projectKey: string) => void
  setBoard: (boardId: number | null, boardType?: 'scrum' | 'kanban' | 'simple' | null) => void
  setOpenAIKey: (key: string) => void
  setZephyrCredentials: (accessKey: string, secretKey: string, accountId: string, baseUrl: string, projectKey: string, productType: 'zephyr-scale' | 'zephyr-squad' | '') => void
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
      zephyrAccessKey: '',
      zephyrSecretKey: '',
      zephyrAccountId: '',
      zephyrBaseUrl: 'https://prod-api.zephyr4jiracloud.com/connect',
      zephyrProjectKey: '',
      zephyrProductType: '',
      setCredentials: (jiraBaseUrl, email, apiToken) =>
        set({ jiraBaseUrl, email, apiToken, isConnected: false }),
      setProject: (projectKey) => set({ selectedProjectKey: projectKey }),
      setBoard: (boardId, boardType) => set({ selectedBoardId: boardId, selectedBoardType: boardType ?? null }),
      setOpenAIKey: (key) => set({ openaiApiKey: key }),
      setZephyrCredentials: (accessKey, secretKey, accountId, baseUrl, projectKey, productType) =>
        set({ zephyrAccessKey: accessKey, zephyrSecretKey: secretKey, zephyrAccountId: accountId, zephyrBaseUrl: baseUrl, zephyrProjectKey: projectKey, zephyrProductType: productType }),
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
          zephyrAccessKey: '',
          zephyrSecretKey: '',
          zephyrAccountId: '',
          zephyrBaseUrl: 'https://prod-api.zephyr4jiracloud.com/connect',
          zephyrProjectKey: '',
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
        zephyrAccessKey: state.zephyrAccessKey,
        zephyrSecretKey: state.zephyrSecretKey,
        zephyrAccountId: state.zephyrAccountId,
        zephyrBaseUrl: state.zephyrBaseUrl,
        zephyrProjectKey: state.zephyrProjectKey,
      }),
    }
  )
)

import OpenAI from 'openai'
import { useSettingsStore } from '@/store/settingsStore'

let _client: OpenAI | null = null

export function getOpenAIClient(): OpenAI {
  const { openaiApiKey } = useSettingsStore.getState()
  if (!openaiApiKey) throw new Error('OpenAI API key not configured. Add it in Settings.')

  if (!_client) {
    _client = new OpenAI({
      apiKey: openaiApiKey,
      dangerouslyAllowBrowser: true,
    })
  }

  return _client
}

// Reset when API key changes
useSettingsStore.subscribe((state, prev) => {
  if (state.openaiApiKey !== prev.openaiApiKey) {
    _client = null
  }
})

import { useState, useRef, useEffect, useMemo } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import { useBoardAllIssues, useProjectUsers } from '@/hooks/useJira'
import { calcSprintMetrics } from '@/analytics/sprintAnalytics'
import { calcEpicMetrics } from '@/analytics/epicAnalytics'
import { calcWorkloadDistribution } from '@/analytics/teamAnalytics'
import { getOpenAIClient } from '@/ai/openaiClient'
import {
  buildSprintContext,
  buildEpicContext,
  buildTeamContext,
  buildSummaryContext,
} from '@/ai/contextBuilder'
import {
  SYSTEM_PROMPT,
  sprintHealthPrompt,
  epicRiskPrompt,
  teamLoadPrompt,
  portfolioHealthPrompt,
  freeFormPrompt,
} from '@/ai/prompts'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/form'
import { Brain, Send, Loader2, Sparkles, AlertCircle, Settings } from 'lucide-react'
import { Link } from 'react-router-dom'
import { deriveEpicsFromIssues } from '@/lib/utils'

const QUICK_QUESTIONS = [
  { label: 'Sprint Health Analysis', type: 'sprint-health' },
  { label: 'Epic Risk Assessment', type: 'epic-risk' },
  { label: 'Team Overload Check', type: 'team-load' },
  { label: 'Portfolio Summary', type: 'portfolio' },
]

interface Message {
  role: 'user' | 'assistant'
  content: string
}

export function AIInsightsPage() {
  const { selectedBoardId, selectedProjectKey, openaiApiKey } = useSettingsStore()
  const { data: issues = [], sprints, activeSprint } = useBoardAllIssues(selectedBoardId)
  const { data: users = [] } = useProjectUsers(selectedProjectKey || null)

  const epics = useMemo(() => deriveEpicsFromIssues(issues), [issues])

  const sprintMetricsList = useMemo(() =>
    sprints.filter((s) => s.state !== 'future').map((s) => calcSprintMetrics(s, issues)),
    [sprints, issues]
  )
  const epicMetrics = useMemo(() =>
    epics.map((e) => calcEpicMetrics(e, issues.filter((i) => i.epicKey === e.key), sprintMetricsList)),
    [epics, issues, sprintMetricsList]
  )
  const teamMetrics = useMemo(() => calcWorkloadDistribution(issues, users), [issues, users])

  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  function buildContext(type: string): string {
    const activeMetrics = activeSprint
      ? calcSprintMetrics(activeSprint, issues)
      : null

    switch (type) {
      case 'sprint-health':
        if (!activeSprint || !activeMetrics) return 'No active sprint data available.'
        return buildSprintContext(activeSprint, issues, activeMetrics)
      case 'epic-risk':
        if (!epicMetrics.length) return 'No epic data available.'
        return epicMetrics.map((em) => buildEpicContext(em.epic, issues.filter((i) => i.epicKey === em.epic.key), em)).join('\n\n')
      case 'team-load':
        return buildTeamContext(teamMetrics, issues)
      case 'portfolio':
      default:
        return buildSummaryContext(issues, sprintMetricsList, epicMetrics)
    }
  }

  async function sendMessage(userMessage: string, contextType = 'custom') {
    if (!userMessage.trim() || streaming) return
    setError(null)

    const context = buildContext(contextType)

    let prompt: string
    switch (contextType) {
      case 'sprint-health':
        prompt = sprintHealthPrompt(context)
        break
      case 'epic-risk':
        prompt = epicRiskPrompt(context)
        break
      case 'team-load':
        prompt = teamLoadPrompt(context)
        break
      case 'portfolio':
        prompt = portfolioHealthPrompt(context)
        break
      default:
        prompt = freeFormPrompt(context, userMessage)
    }

    const displayMessage = contextType === 'custom' ? userMessage : userMessage
    setMessages((prev) => [...prev, { role: 'user', content: displayMessage }])
    setInput('')
    setStreaming(true)

    let assistantMessage = ''
    setMessages((prev) => [...prev, { role: 'assistant', content: '' }])

    try {
      const client = getOpenAIClient()
      const stream = await client.chat.completions.create({
        model: 'gpt-4o',
        stream: true,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: prompt },
        ],
        max_tokens: 1500,
        temperature: 0.3,
      })

      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content ?? ''
        assistantMessage += delta
        setMessages((prev) => {
          const updated = [...prev]
          updated[updated.length - 1] = { role: 'assistant', content: assistantMessage }
          return updated
        })
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI request failed'
      setError(msg)
      setMessages((prev) => prev.slice(0, -1)) // remove empty assistant message
    } finally {
      setStreaming(false)
    }
  }

  if (!openaiApiKey) {
    return (
      <div className="p-6 flex flex-col items-center justify-center min-h-96 text-center">
        <div className="w-16 h-16 rounded-full bg-purple-50 flex items-center justify-center mb-4">
          <Brain size={32} className="text-purple-500" />
        </div>
        <h2 className="text-xl font-semibold text-gray-800 mb-2">OpenAI API Key Required</h2>
        <p className="text-gray-500 text-sm max-w-xs mb-4">
          Add your OpenAI API key in Settings to enable AI-powered insights powered by GPT-4o.
        </p>
        <Link to="/settings">
          <Button variant="primary">
            <Settings size={16} />
            Go to Settings
          </Button>
        </Link>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-4 h-full flex flex-col">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">AI Insights</h1>
        <p className="text-gray-500 text-sm">GPT-4o powered analysis of your Jira data</p>
      </div>

      {/* Quick questions */}
      <div className="flex flex-wrap gap-2">
        {QUICK_QUESTIONS.map((q) => (
          <Button
            key={q.type}
            variant="outline"
            size="sm"
            onClick={() => sendMessage(q.label, q.type)}
            disabled={streaming}
          >
            <Sparkles size={13} />
            {q.label}
          </Button>
        ))}
      </div>

      {/* Chat */}
      <Card className="flex-1 flex flex-col min-h-0">
        <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-48 text-center text-gray-400">
              <Brain size={32} className="mb-2 text-gray-300" />
              <p className="text-sm">Ask a question or click a quick action above</p>
              <p className="text-xs mt-1">e.g. "Why might this sprint fail?" or "Which epics are at risk?"</p>
            </div>
          )}
          {messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-2xl rounded-xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white rounded-br-sm'
                    : 'bg-gray-100 text-gray-800 rounded-bl-sm'
                }`}
              >
                {msg.content || (
                  <span className="flex items-center gap-1 text-gray-400">
                    <Loader2 size={14} className="animate-spin" />
                    Thinking...
                  </span>
                )}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </CardContent>

        {/* Error */}
        {error && (
          <div className="mx-4 mb-2 flex items-center gap-2 text-red-600 text-xs bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            <AlertCircle size={13} className="shrink-0" />
            {error}
          </div>
        )}

        {/* Input */}
        <div className="p-4 border-t border-gray-100 flex gap-2">
          <Textarea
            className="resize-none min-h-0 h-9 py-2"
            placeholder="Ask anything about your Jira data..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                sendMessage(input)
              }
            }}
            disabled={streaming}
          />
          <Button
            variant="primary"
            size="icon"
            onClick={() => sendMessage(input)}
            disabled={streaming || !input.trim()}
          >
            {streaming ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          </Button>
        </div>
      </Card>
    </div>
  )
}

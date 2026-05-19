import { useState } from 'react'
import { CheckCircle2, AlertCircle, Loader2, RefreshCw } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, Label, Select } from '@/components/ui/form'
import { useSettingsStore } from '@/store/settingsStore'
import { getMyself, getProjects, getBoards } from '@/services/jiraService'
import { resetJiraClient } from '@/api/jiraClient'
import type { Project, Board } from '@/models'

export function SettingsPage() {
  const {
    jiraBaseUrl,
    email,
    apiToken,
    selectedProjectKey,
    selectedBoardId,
    openaiApiKey,
    isConnected,
    setCredentials,
    setProject,
    setBoard,
    setOpenAIKey,
    setConnected,
  } = useSettingsStore()

  const queryClient = useQueryClient()

  const [form, setForm] = useState({ jiraBaseUrl, email, apiToken })
  const [openAIForm, setOpenAIForm] = useState(openaiApiKey)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [boards, setBoards] = useState<Board[]>([])

  async function handleTestConnection() {
    setTesting(true)
    setTestResult(null)
    try {
      setCredentials(form.jiraBaseUrl, form.email, form.apiToken)
      resetJiraClient()
      const user = await getMyself()
      setConnected(true)
      setTestResult({ success: true, message: `Connected as ${user.displayName}` })

      // Load projects
      const [projs, allBoards] = await Promise.all([getProjects(), getBoards()])
      setProjects(projs)
      setBoards(allBoards as unknown as Board[])
      queryClient.invalidateQueries()
    } catch (err) {
      setConnected(false)
      setTestResult({
        success: false,
        message: err instanceof Error ? err.message : 'Connection failed',
      })
    } finally {
      setTesting(false)
    }
  }

  async function handleLoadBoards(projectKey: string) {
    setProject(projectKey)
    // Clear board selection when project changes
    setBoard(null, null)
    try {
      const projectBoards = await getBoards(projectKey)
      setBoards(projectBoards as unknown as Board[])
    } catch {
      // silent
    }
  }

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-500 mt-1">Configure your Jira connection and preferences</p>
      </div>

      {/* Jira Connection */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Jira Connection</CardTitle>
          <CardDescription>
            Enter your Jira Cloud credentials. Your API token is stored only in your browser.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="jiraBaseUrl">Jira Base URL</Label>
            <Input
              id="jiraBaseUrl"
              placeholder="https://yourcompany.atlassian.net"
              value={form.jiraBaseUrl}
              onChange={(e) => setForm({ ...form, jiraBaseUrl: e.target.value })}
            />
            <p className="text-xs text-gray-400">
              The base URL of your Jira Cloud instance (no trailing slash)
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">Email Address</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@company.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="apiToken">API Token</Label>
            <Input
              id="apiToken"
              type="password"
              placeholder="Your Jira API token"
              value={form.apiToken}
              onChange={(e) => setForm({ ...form, apiToken: e.target.value })}
            />
            <p className="text-xs text-gray-400">
              Generate at{' '}
              <a
                href="https://id.atlassian.com/manage-profile/security/api-tokens"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-500 hover:underline"
              >
                id.atlassian.com/manage-profile/security/api-tokens
              </a>
            </p>
          </div>

          {testResult && (
            <div
              className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
                testResult.success
                  ? 'bg-green-50 text-green-700 border border-green-200'
                  : 'bg-red-50 text-red-700 border border-red-200'
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 size={16} className="shrink-0" />
              ) : (
                <AlertCircle size={16} className="shrink-0" />
              )}
              {testResult.message}
            </div>
          )}

          <Button
            onClick={handleTestConnection}
            disabled={testing || !form.jiraBaseUrl || !form.email || !form.apiToken}
            variant="primary"
          >
            {testing ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Testing...
              </>
            ) : (
              <>
                <RefreshCw size={16} />
                Test Connection
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Project & Board Selection */}
      {(isConnected || projects.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Project & Board</CardTitle>
            <CardDescription>Select the Jira project and board to analyze</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="project">Project</Label>
              <Select
                id="project"
                value={selectedProjectKey}
                onChange={(e) => handleLoadBoards(e.target.value)}
              >
                <option value="">Select a project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.key}>
                    {p.name} ({p.key})
                  </option>
                ))}
              </Select>
            </div>

            {boards.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="board">Board</Label>
                <Select
                  id="board"
                  value={selectedBoardId ?? ''}
                  onChange={(e) => {
                    const b = boards.find((x) => x.id === Number(e.target.value))
                    if (b) setBoard(b.id, b.type)
                  }}
                >
                  <option value="">Select a board...</option>
                  {boards.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* OpenAI */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">AI Configuration</CardTitle>
          <CardDescription>
            Optional: Add your OpenAI API key to enable AI-powered insights
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="openaiKey">OpenAI API Key</Label>
            <Input
              id="openaiKey"
              type="password"
              placeholder="sk-..."
              value={openAIForm}
              onChange={(e) => setOpenAIForm(e.target.value)}
            />
          </div>
          <Button
            variant="secondary"
            onClick={() => setOpenAIKey(openAIForm)}
            disabled={!openAIForm}
          >
            Save API Key
          </Button>
        </CardContent>
      </Card>

      {/* Vite proxy note */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">CORS Configuration</CardTitle>
          <CardDescription>How Jira API calls are routed</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-600">
            In development, requests to <code className="bg-gray-100 px-1 rounded">/jira-api/*</code> are
            proxied to your Jira instance via the Vite dev server. Update{' '}
            <code className="bg-gray-100 px-1 rounded">VITE_JIRA_BASE_URL</code> in your{' '}
            <code className="bg-gray-100 px-1 rounded">.env.local</code> file to match your Jira base URL.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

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
    zephyrAccessKey,
    zephyrSecretKey,
    zephyrAccountId,
    zephyrBaseUrl,
    zephyrProjectKey,
    zephyrProductType,
    setCredentials,
    setProject,
    setBoard,
    setOpenAIKey,
    setZephyrCredentials,
    setConnected,
  } = useSettingsStore()

  const queryClient = useQueryClient()

  const [form, setForm] = useState({ jiraBaseUrl, email, apiToken })
  const [openAIForm, setOpenAIForm] = useState(openaiApiKey)
  const [zephyrForm, setZephyrForm] = useState<{
    accessKey: string
    secretKey: string
    accountId: string
    baseUrl: string
    projectKey: string
    productType: 'zephyr-scale' | 'zephyr-squad' | ''
  }>({
    accessKey: zephyrAccessKey,
    secretKey: zephyrSecretKey,
    accountId: zephyrAccountId,
    baseUrl: zephyrBaseUrl || 'https://prod-api.zephyr4jiracloud.com/connect',
    projectKey: zephyrProjectKey,
    productType: zephyrProductType || '',
  })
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

      {/* Zephyr Configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Zephyr Scale Configuration</CardTitle>
          <CardDescription>
            Optional: Configure Zephyr Scale integration for test execution reports
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="zephyrProductType">Zephyr Product Type</Label>
            <Select
              id="zephyrProductType"
              value={zephyrForm.productType}
              onChange={(e) => {
                const productType = e.target.value as 'zephyr-scale' | 'zephyr-squad' | ''
                let defaultBaseUrl = zephyrForm.baseUrl
                
                // Auto-set the correct default URL based on product type
                if (productType === 'zephyr-scale') {
                  defaultBaseUrl = 'https://api.zephyrscale.smartbear.com/v2'
                } else if (productType === 'zephyr-squad') {
                  defaultBaseUrl = 'https://prod-api.zephyr4jiracloud.com/connect'
                }
                
                setZephyrForm({ ...zephyrForm, productType, baseUrl: defaultBaseUrl })
              }}
            >
              <option value="">Select Zephyr product...</option>
              <option value="zephyr-scale">Zephyr Scale (v2 API - Bearer Token)</option>
              <option value="zephyr-squad">Zephyr Squad / Zephyr for Jira Cloud (v1 API - JWT)</option>
            </Select>
            <p className="text-xs text-gray-400">
              <strong>How to check:</strong> Go to Jira → Apps → Zephyr. If you see "Zephyr Scale" in the title, select v2. 
              If it says "Zephyr Squad" or "Zephyr for Jira", select v1.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="zephyrAccessKey">Access Key</Label>
            <Input
              id="zephyrAccessKey"
              type="text"
              placeholder="Your Zephyr access key"
              value={zephyrForm.accessKey}
              onChange={(e) => setZephyrForm({ ...zephyrForm, accessKey: e.target.value })}
            />
            <p className="text-xs text-gray-400">
              Generate at Zephyr Scale &gt; API Access Tokens
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="zephyrSecretKey">Secret Key</Label>
            <Input
              id="zephyrSecretKey"
              type="password"
              placeholder="Your Zephyr secret key"
              value={zephyrForm.secretKey}
              onChange={(e) => setZephyrForm({ ...zephyrForm, secretKey: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="zephyrAccountId">Account ID</Label>
            <Input
              id="zephyrAccountId"
              type="text"
              placeholder="Your Atlassian Account ID"
              value={zephyrForm.accountId}
              onChange={(e) => setZephyrForm({ ...zephyrForm, accountId: e.target.value })}
            />
            <p className="text-xs text-gray-400">
              Found in your Atlassian profile URL or Zephyr API settings
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="zephyrBaseUrl">Base URL</Label>
            <Input
              id="zephyrBaseUrl"
              type="text"
              placeholder={zephyrForm.productType === 'zephyr-scale' 
                ? 'https://api.zephyrscale.smartbear.com/v2' 
                : 'https://prod-api.zephyr4jiracloud.com/connect'}
              value={zephyrForm.baseUrl}
              onChange={(e) => setZephyrForm({ ...zephyrForm, baseUrl: e.target.value })}
            />
            <p className="text-xs text-gray-400">
              {zephyrForm.productType === 'zephyr-scale' 
                ? 'Default: https://api.zephyrscale.smartbear.com/v2 (Zephyr Scale uses v2 API)' 
                : 'Default: https://prod-api.zephyr4jiracloud.com/connect (Zephyr Squad uses v1 API with /connect)'}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="zephyrProjectKey">Project Key (Optional)</Label>
            <Input
              id="zephyrProjectKey"
              type="text"
              placeholder="e.g., PROJ"
              value={zephyrForm.projectKey}
              onChange={(e) => setZephyrForm({ ...zephyrForm, projectKey: e.target.value })}
            />
          </div>

          <Button
            variant="secondary"
            onClick={() => setZephyrCredentials(
              zephyrForm.accessKey,
              zephyrForm.secretKey,
              zephyrForm.accountId,
              zephyrForm.baseUrl,
              zephyrForm.projectKey,
              zephyrForm.productType
            )}
            disabled={!zephyrForm.accessKey || !zephyrForm.secretKey || !zephyrForm.accountId || !zephyrForm.productType}
          >
            Save Zephyr Configuration
          </Button>
        </CardContent>
      </Card>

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

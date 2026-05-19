import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useSettingsStore } from '@/store/settingsStore'
import { useSprints, useBoards } from '@/hooks/useJira'
import { Select, Label } from '@/components/ui/form'

export function GlobalFilters() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { selectedBoardId, selectedProjectKey, setBoard } = useSettingsStore()

  const { data: boards = [] } = useBoards(selectedProjectKey ?? undefined)
  const { data: sprints = [] } = useSprints(selectedBoardId)

  const selectedSprintId = searchParams.get('sprint') ?? ''
  const dateFrom = searchParams.get('from') ?? ''
  const dateTo = searchParams.get('to') ?? ''

  const setParam = useCallback(
    (key: string, value: string) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      })
    },
    [setSearchParams]
  )

  return (
    <div className="flex flex-wrap items-center gap-3 px-6 py-2 border-b border-gray-100 bg-white text-sm">
      {/* Board switcher */}
      {boards.length > 1 && (
        <div className="flex items-center gap-1.5">
          <Label htmlFor="gf-board" className="text-xs text-gray-500 whitespace-nowrap">
            Board
          </Label>
          <Select
            id="gf-board"
            className="h-7 text-xs py-0 w-44"
            value={selectedBoardId ?? ''}
            onChange={(e) => setBoard(Number(e.target.value))}
          >
            <option value="">All boards</option>
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </div>
      )}

      {/* Sprint selector */}
      {sprints.length > 0 && (
        <div className="flex items-center gap-1.5">
          <Label htmlFor="gf-sprint" className="text-xs text-gray-500 whitespace-nowrap">
            Sprint
          </Label>
          <Select
            id="gf-sprint"
            className="h-7 text-xs py-0 w-48"
            value={selectedSprintId}
            onChange={(e) => setParam('sprint', e.target.value)}
          >
            <option value="">All sprints</option>
            {sprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}{s.state === 'active' ? ' (Active)' : ''}
              </option>
            ))}
          </Select>
        </div>
      )}

      {/* Date range */}
      <div className="flex items-center gap-1.5">
        <Label htmlFor="gf-from" className="text-xs text-gray-500">
          From
        </Label>
        <input
          id="gf-from"
          type="date"
          className="h-7 text-xs border border-gray-200 rounded-md px-2 focus:outline-none focus:ring-1 focus:ring-blue-400"
          value={dateFrom}
          onChange={(e) => setParam('from', e.target.value)}
        />
      </div>
      <div className="flex items-center gap-1.5">
        <Label htmlFor="gf-to" className="text-xs text-gray-500">
          To
        </Label>
        <input
          id="gf-to"
          type="date"
          className="h-7 text-xs border border-gray-200 rounded-md px-2 focus:outline-none focus:ring-1 focus:ring-blue-400"
          value={dateTo}
          onChange={(e) => setParam('to', e.target.value)}
        />
      </div>

      {(dateFrom || dateTo || selectedSprintId) && (
        <button
          className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
          onClick={() => setSearchParams({})}
        >
          Clear filters
        </button>
      )}
    </div>
  )
}

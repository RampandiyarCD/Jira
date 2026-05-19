import { useEffect } from 'react'
import { AppRouter } from './router'
import { useToast } from '@/components/ui/toast'
import { setApiErrorHandler } from '@/api/jiraClient'

export default function App() {
  const toast = useToast()

  useEffect(() => {
    setApiErrorHandler((msg) => toast(msg, 'error'))
  }, [toast])

  return <AppRouter />
}

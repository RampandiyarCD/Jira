import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from 'react'

type Variant = 'default' | 'success' | 'error' | 'warning'

interface ToastItem {
  id: string
  message: string
  variant: Variant
}

type AddToast = (message: string, variant?: Variant) => void

const ToastContext = createContext<AddToast>(() => {})

export function useToast() {
  return useContext(ToastContext)
}

const variantClasses: Record<Variant, string> = {
  default: 'bg-gray-800 text-white',
  success: 'bg-green-700 text-white',
  error: 'bg-red-700 text-white',
  warning: 'bg-yellow-600 text-white',
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const addToast = useCallback<AddToast>((message, variant = 'default') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((prev) => [...prev.slice(-4), { id, message, variant }])
    setTimeout(
      () => setToasts((prev) => prev.filter((t) => t.id !== id)),
      4000
    )
  }, [])

  return (
    <ToastContext.Provider value={addToast}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium pointer-events-auto animate-fade-in ${variantClasses[t.variant]}`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

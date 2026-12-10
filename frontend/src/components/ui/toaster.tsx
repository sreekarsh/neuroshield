import { useState } from 'react'
import { X } from 'lucide-react'

interface Toast {
  id: string
  title: string
  description?: string
  variant?: 'default' | 'destructive'
}

let toastListeners: (toast: Toast) => void = () => {}

export const useToast = () => {
  return {
    toast: (toast: Omit<Toast, 'id'>) => {
      const id = Math.random().toString(36).substr(2, 9)
      toastListeners({ id, ...toast })
    },
  }
}

export const Toaster = () => {
  const [toasts, setToasts] = useState<Toast[]>([])

  toastListeners = (toast: Toast) => {
    setToasts(prev => [...prev, toast])
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== toast.id))
    }, 5000)
  }

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2">
      {toasts.map((toast) => (
        <div 
          key={toast.id}
          className="p-4 rounded-lg shadow-lg bg-card border border-border animate-in slide-in-from-right-0"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="font-medium text-foreground">{toast.title}</p>
              {toast.description && (
                <p className="text-sm text-muted-foreground">{toast.description}</p>
              )}
            </div>
            <button 
              onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
              className="p-1 hover:bg-card/50 rounded"
            >
              <X className="h-4 w-4 text-muted-foreground" />
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

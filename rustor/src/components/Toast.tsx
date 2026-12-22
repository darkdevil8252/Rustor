import { createContext, useContext, useState, useCallback, ReactNode, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, CheckCircle, AlertCircle, AlertTriangle, Info, Loader2 } from 'lucide-react'

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'loading'

export interface Toast {
  id: string
  type: ToastType
  title: string
  message?: string
  duration?: number // 0 = no auto-dismiss
  action?: {
    label: string
    onClick: () => void
  }
  dismissible?: boolean
  progress?: number // for loading toasts
}

interface ToastContextType {
  toasts: Toast[]
  showToast: (toast: Omit<Toast, 'id'>) => string
  dismissToast: (id: string) => void
  dismissAll: () => void
  updateToast: (id: string, updates: Partial<Toast>) => void
}

const ToastContext = createContext<ToastContextType | null>(null)

// Fallback used when no ToastProvider is present. This keeps components that
// call useToast (e.g. CommandPalette) from crashing when rendered outside a
// provider (such as in isolated tests). Inside the app a provider is always
// present, so real toast behavior is unaffected.
const NOOP_TOAST_CONTEXT: ToastContextType = {
  toasts: [],
  showToast: () => '',
  dismissToast: () => {},
  dismissAll: () => {},
  updateToast: () => {},
}

export const useToast = () => {
  const context = useContext(ToastContext)
  return context ?? NOOP_TOAST_CONTEXT
}

interface ToastProviderProps {
  children: ReactNode
}

export function ToastProvider({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const showToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).substring(2, 9)
    const newToast: Toast = { ...toast, id, duration: toast.duration ?? 5000, dismissible: toast.dismissible ?? true }
    setToasts(prev => [...prev, newToast])
    return id
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  const dismissAll = useCallback(() => {
    setToasts([])
  }, [])

  const updateToast = useCallback((id: string, updates: Partial<Toast>) => {
    setToasts(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t))
  }, [])

  return (
    <ToastContext.Provider value={{ toasts, showToast, dismissToast, dismissAll, updateToast }}>
      {children}
    </ToastContext.Provider>
  )
}

// ToastItem component - uses motion.div for animations
function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: string) => void }) {
  const icons = {
    success: CheckCircle,
    error: AlertCircle,
    warning: AlertTriangle,
    info: Info,
    loading: Loader2,
  }

  const colors = {
    success: 'bg-green-500/20 border-green-500/50 text-green-400',
    error: 'bg-red-500/20 border-red-500/50 text-red-400',
    warning: 'bg-yellow-500/20 border-yellow-500/50 text-yellow-400',
    info: 'bg-blue-500/20 border-blue-500/50 text-blue-400',
    loading: 'bg-gray-500/20 border-gray-500/50 text-gray-400',
  }

  const Icon = icons[toast.type]
  const colorClass = colors[toast.type]

  useEffect(() => {
    if (toast.duration && toast.duration > 0) {
      const timer = setTimeout(() => onDismiss(toast.id), toast.duration)
      return () => clearTimeout(timer)
    }
  }, [toast.id, toast.duration, onDismiss])

  return (
    <motion.div
      initial={{ opacity: 0, x: 300, scale: 0.95 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 300, scale: 0.95 }}
      transition={{ type: 'spring', damping: 25, stiffness: 300 }}
      className={`flex items-start gap-3 p-4 rounded-lg border ${colorClass} backdrop-blur-sm shadow-xl min-w-[300px] max-w-md`}
    >
      <div className="flex-shrink-0 mt-0.5">
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-medium">{toast.title}</p>
        {toast.message && <p className="text-sm opacity-80 mt-1">{toast.message}</p>}
        {toast.action && (
          <button
            onClick={() => { toast.action?.onClick(); onDismiss(toast.id); }}
            className="mt-2 text-xs underline hover:no-underline font-medium"
          >
            {toast.action.label}
          </button>
        )}
        {toast.progress !== undefined && (
          <div className="mt-2 h-1 bg-current/20 rounded-full overflow-hidden">
            <motion.div
              animate={{ width: `${toast.progress}%` }}
              className="h-full bg-current transition-all duration-300"
            />
          </div>
        )}
      </div>
      <button
        onClick={() => onDismiss(toast.id)}
        className="flex-shrink-0 opacity-60 hover:opacity-100 transition-opacity p-1 -mt-1 -mr-1"
        aria-label="Dismiss"
      >
        <X className="w-4 h-4" />
      </button>
    </motion.div>
  )
}

// ToastContainer - renders toasts with AnimatePresence
// This component is designed to be rendered at the root level
export function ToastContainer() {
  const { toasts, dismissToast } = useToast()

  return (
    <AnimatePresence>
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>
    </AnimatePresence>
  )
}

// ToastProvider with built-in ToastContainer
interface ToastProviderProps {
  children: ReactNode
}

export function ToastProviderWithContainer({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const showToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).substring(2, 9)
    const newToast: Toast = { ...toast, id, duration: toast.duration ?? 5000, dismissible: toast.dismissible ?? true }
    setToasts(prev => [...prev, newToast])
    return id
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  const dismissAll = useCallback(() => {
    setToasts([])
  }, [])

  const updateToast = useCallback((id: string, updates: Partial<Toast>) => {
    setToasts(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t))
  }, [])

  useEffect(() => {
    toast.setShowToast(showToast)
    toast.setDismissToast(dismissToast)
  }, [showToast, dismissToast])

  return (
    <ToastContext.Provider value={{ toasts, showToast, dismissToast, dismissAll, updateToast }}>
      {children}
      <ToastContainer />
    </ToastContext.Provider>
  )
}

// Helper functions for use outside React components
let _showToast: (toast: Omit<Toast, 'id'>) => string = () => ''
let _dismissToast: (id: string) => void = () => {}

export const toast = {
  setShowToast: (fn: typeof _showToast) => { _showToast = fn },
  setDismissToast: (fn: typeof _dismissToast) => { _dismissToast = fn },
  success: (title: string, message?: string, options?: Partial<Toast>) => 
    _showToast({ type: 'success', title, message, ...options }),
  error: (title: string, message?: string, options?: Partial<Toast>) => 
    _showToast({ type: 'error', title, message, ...options }),
  warning: (title: string, message?: string, options?: Partial<Toast>) => 
    _showToast({ type: 'warning', title, message, ...options }),
  info: (title: string, message?: string, options?: Partial<Toast>) => 
    _showToast({ type: 'info', title, message, ...options }),
  loading: (title: string, message?: string, options?: Partial<Toast>) => 
    _showToast({ type: 'loading', title, message, duration: 0, dismissible: false, ...options }),
  dismiss: (id: string) => _dismissToast(id),
  dismissAll: () => { /* Not available outside context */ },
}
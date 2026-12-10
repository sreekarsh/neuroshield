import { useCallback, useEffect, useRef, useState } from 'react'

export interface ToastMsg {
  id: number
  msg: string
  err: boolean
}

const checkIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="#22D3EE" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 11.1V12a10 10 0 11-5.9-9.1" />
    <path d="M22 4L12 14.01l-3-3" />
  </svg>
)

const alertIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="#FCA5A5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />
    <path d="M12 9v4M12 17h.01" />
  </svg>
)

export function useToasts() {
  const [toasts, setToasts] = useState<ToastMsg[]>([])
  const seq = useRef(0)
  const timers = useRef<number[]>([])

  const pushToast = useCallback((msg: string, err = false) => {
    const id = seq.current + 1
    seq.current = id
    setToasts((prev) => [...prev, { id, msg, err }])
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id))
    }, 3400)
    timers.current.push(timer)
  }, [])

  useEffect(
    () => () => {
      timers.current.forEach((timer) => window.clearTimeout(timer))
      timers.current = []
    },
    [],
  )

  return { toasts, pushToast }
}

export function ToastStack({ toasts }: { toasts: ToastMsg[] }) {
  return (
    <div className="toasts">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast ${toast.err ? 'err' : ''}`}>
          {toast.err ? alertIcon : checkIcon}
          <span>{toast.msg}</span>
        </div>
      ))}
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { createAutosave } from './autosave.js'
import { t } from './i18n.js'

const DELAY_MS = 800

// A text being typed on the canvas is only part of the page once its box loses focus.
const commitTyping = () => {
  const el = document.activeElement
  if (el?.matches('input, textarea')) flushSync(() => el.blur())
}

/** Autosaves an editor: shortly after a change, when it is closed, and when the tab is hidden or closed. */
export function useAutosave(options) {
  const latest = useRef(options)
  latest.current = options
  const [status, setStatus] = useState('')
  const [saver] = useState(() => createAutosave({
    read: () => latest.current.read(),
    request: (data) => latest.current.request(data),
    saved: (json) => latest.current.saved?.(json),
    onStatus: (key) => setStatus(t(key)),
  }))

  const changes = JSON.stringify(options.read())
  useEffect(() => {
    const timer = setTimeout(saver.save, DELAY_MS)
    return () => clearTimeout(timer)
  }, [changes])
  useEffect(() => () => void saver.save(), [])

  useEffect(() => {
    const hidden = () => document.visibilityState === 'hidden' && saver.save() // phones may drop a hidden tab without a word
    const hide = () => { commitTyping(); saver.leave() }
    const warn = (e) => {
      commitTyping()
      if (!saver.atRisk()) return
      e.preventDefault()
      e.returnValue = ''
    }
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', hide)
    window.addEventListener('beforeunload', warn)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('beforeunload', warn)
    }
  }, [])

  return { status, setStatus, markSaved: saver.markSaved }
}

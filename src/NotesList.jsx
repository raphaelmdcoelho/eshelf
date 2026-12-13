import { useEffect, useState } from 'react'
import { Button } from '@grass-ds/react/button'

const REQUEST_TIMEOUT_MS = 8000

// Keep in sync with COLORS in server/index.js.
const COLORS = {
  default: '#e5e7eb',
  red: '#fecaca',
  orange: '#fed7aa',
  yellow: '#fef08a',
  green: '#bbf7d0',
  blue: '#bfdbfe',
  purple: '#e9d5ff',
}

// Tilt toward the cursor: max 12deg, set as CSS vars so React doesn't re-render.
export function tilt(e) {
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 24}deg`)
  el.style.setProperty('--rx', `${-((e.clientY - r.top) / r.height - 0.5) * 24}deg`)
}

export function untilt(e) {
  e.currentTarget.style.removeProperty('--rx')
  e.currentTarget.style.removeProperty('--ry')
}

export default function NotesList({ binderId, onOpen }) {
  const [notes, setNotes] = useState(null)
  const [error, setError] = useState(false)
  const [openId, setOpenId] = useState(null) // note whose color picker is shown
  const [openFailed, setOpenFailed] = useState(false)
  const [deleteFailed, setDeleteFailed] = useState(false)

  useEffect(() => {
    // Cancelled on unmount or after the timeout, so a request can't hang forever.
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])

    fetch(`/api/notes?binder=${binderId}`, { signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
      .then(setNotes)
      .catch(() => !controller.signal.aborted && setError(true))

    return () => controller.abort()
  }, [binderId])

  // Close the color picker on any click outside its note.
  useEffect(() => {
    if (!openId) return
    const close = (e) => !e.target.closest(`[data-note-id="${openId}"]`) && setOpenId(null)
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [openId])

  const pickColor = async (id, color) => {
    const previous = notes
    setNotes(notes.map((n) => (n.id === id ? { ...n, color } : n)))
    try {
      const res = await fetch(`/api/notes/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ color }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (!res.ok) throw new Error(res.status)
    } catch {
      setNotes(previous) // roll back the optimistic update
    }
  }

  const openNote = async (id) => {
    setOpenFailed(false)
    try {
      const res = await fetch(`/api/notes/${id}`, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
      if (!res.ok) throw new Error(res.status)
      const { title, content } = await res.json()
      onOpen({ id, title, items: content.items ?? [] })
    } catch {
      setOpenFailed(true)
    }
  }

  const removeNote = async (note) => {
    if (!confirm(`Delete "${note.title}"? This cannot be undone.`)) return
    setDeleteFailed(false)
    try {
      const res = await fetch(`/api/notes/${note.id}`, { method: 'DELETE', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
      if (!res.ok && res.status !== 404) throw new Error(res.status)
      setNotes(notes.filter((n) => n.id !== note.id))
    } catch {
      setDeleteFailed(true)
    }
  }

  if (error) return <p role="alert">Could not load notes.</p>
  if (!notes) return <p>Loading notes…</p>
  if (notes.length === 0) return <p>No notes created yet.</p>

  return (
    <>
    {openFailed && <p role="alert">Could not open the note.</p>}
    {deleteFailed && <p role="alert">Could not delete the note.</p>}
    <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '48px 16px' }}>
      {notes.map((note, i) => (
        <li key={note.id} className="note-item" data-note-id={note.id} style={{ position: 'relative', '--i': i }}>
          <button
            type="button"
            className="note-card"
            onMouseMove={tilt}
            onMouseLeave={untilt}
            onClick={() => openNote(note.id)}
            style={{
              width: '100%',
              minHeight: 100,
              padding: 16,
              border: '1px solid rgba(0,0,0,.15)',
              borderRadius: 'var(--gr-radius-surface)',
              background: COLORS[note.color] ?? COLORS.default,
              color: '#111',
              font: 'inherit',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {note.title}
          </button>
          <div className="note-actions">
            <Button
              variant="secondary"
              aria-label={`Change color of ${note.title}`}
              title="Change color"
              aria-expanded={openId === note.id}
              onClick={() => setOpenId(openId === note.id ? null : note.id)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.6-1.2 0-2.5 1.5-2.5H17a4 4 0 0 0 4-4C21 6.500 17 3 12 3z" />
                <circle cx="7.5" cy="11" r="1" /><circle cx="12" cy="7.5" r="1" /><circle cx="16.5" cy="11" r="1" />
              </svg>
            </Button>
            <Button
              variant="danger"
              aria-label={`Delete ${note.title}`}
              title="Delete note"
              onClick={() => removeNote(note)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" />
              </svg>
            </Button>
          </div>
          {openId === note.id && (
            <div role="group" aria-label="Note color" style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 8 }}>
              {Object.entries(COLORS).map(([name, hex]) => (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  aria-pressed={note.color === name}
                  onClick={() => pickColor(note.id, name)}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    background: hex,
                    border: note.color === name ? '2px solid #111' : '1px solid rgba(0,0,0,.3)',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
    </>
  )
}

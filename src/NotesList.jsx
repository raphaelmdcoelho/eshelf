import { useEffect, useState } from 'react'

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

export default function NotesList({ onOpen }) {
  const [notes, setNotes] = useState(null)
  const [error, setError] = useState(false)
  const [openId, setOpenId] = useState(null) // note whose color picker is shown
  const [openFailed, setOpenFailed] = useState(false)

  useEffect(() => {
    // Cancelled on unmount or after the timeout, so a request can't hang forever.
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])

    fetch('/api/notes', { signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
      .then(setNotes)
      .catch(() => !controller.signal.aborted && setError(true))

    return () => controller.abort()
  }, [])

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

  if (error) return <p role="alert">Could not load notes.</p>
  if (!notes) return <p>Loading notes…</p>
  if (notes.length === 0) return <p>No notes created yet.</p>

  return (
    <>
    {openFailed && <p role="alert">Could not open the note.</p>}
    <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 16 }}>
      {notes.map((note) => (
        <li key={note.id}>
          <button
            type="button"
            onClick={() => openNote(note.id)}
            style={{
              width: '100%',
              minHeight: 100,
              padding: 16,
              border: '1px solid rgba(0,0,0,.15)',
              borderRadius: 8,
              background: COLORS[note.color] ?? COLORS.default,
              color: '#111',
              font: 'inherit',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {note.title}
          </button>
          <button
            type="button"
            aria-expanded={openId === note.id}
            onClick={() => setOpenId(openId === note.id ? null : note.id)}
            style={{ display: 'block', margin: '8px auto 0', font: 'inherit', fontSize: 12, cursor: 'pointer' }}
          >
            Color
          </button>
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

import { useEffect, useState } from 'react'
import { Button } from '@grass-ds/react/button'
import { t } from './i18n.js'

const REQUEST_TIMEOUT_MS = 8000

// Keep in sync with COLORS in server/index.js. Each color has /topic-{image}.png in public/.
const COLORS = {
  default: 'white',
  red: 'red',
  yellow: 'yellow',
  green: 'green',
  blue: 'blue',
  purple: 'purple',
}
const topicImg = (color) => `/topic-${COLORS[color] ?? COLORS.default}.png`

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
  const [filter, setFilter] = useState(null) // tag the list is narrowed to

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

  const patchNote = async (id, patch) => {
    const previous = notes
    setNotes(notes.map((n) => (n.id === id ? { ...n, ...patch } : n)))
    try {
      const res = await fetch(`/api/notes/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (!res.ok) throw new Error(res.status)
    } catch {
      setNotes(previous) // roll back the optimistic update
    }
  }

  const pickColor = (id, color) => patchNote(id, { color })

  const editTags = (note) => {
    const input = prompt(t('Tags, separated by commas'), note.tags.join(', '))
    if (input === null) return
    const tags = [...new Set(input.split(',').map((x) => x.trim().slice(0, 30)).filter(Boolean))].slice(0, 10)
    patchNote(note.id, { tags })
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
    if (!confirm(`${t('Delete this subject? This cannot be undone.')}\n"${note.title}"`)) return
    setDeleteFailed(false)
    try {
      const res = await fetch(`/api/notes/${note.id}`, { method: 'DELETE', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
      if (!res.ok && res.status !== 404) throw new Error(res.status)
      setNotes(notes.filter((n) => n.id !== note.id))
    } catch {
      setDeleteFailed(true)
    }
  }

  if (error) return <p role="alert">{t('Could not load subjects.')}</p>
  if (!notes) return <p>{t('Loading subjects…')}</p>
  if (notes.length === 0) return <p>{t('No subjects created yet.')}</p>

  const allTags = [...new Set(notes.flatMap((n) => n.tags))].sort()
  const shown = filter && allTags.includes(filter) ? notes.filter((n) => n.tags.includes(filter)) : notes

  return (
    <>
    {allTags.length > 0 && (
      <div role="group" aria-label={t('Filter by tag')} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
        {allTags.map((tag) => (
          <button key={tag} type="button" aria-pressed={filter === tag} onClick={() => setFilter(filter === tag ? null : tag)} style={{ cursor: 'pointer', borderRadius: 12, padding: '2px 10px', border: '1px solid currentColor', background: filter === tag ? 'currentColor' : 'transparent', color: 'inherit' }}>
            <span style={{ mixBlendMode: filter === tag ? 'difference' : 'normal' }}>#{tag}</span>
          </button>
        ))}
      </div>
    )}
    {openFailed && <p role="alert">{t('Could not open the subject.')}</p>}
    {deleteFailed && <p role="alert">{t('Could not delete the subject.')}</p>}
    <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '48px 16px' }}>
      {shown.map((note, i) => (
        <li key={note.id} className="note-item" data-note-id={note.id} style={{ position: 'relative', '--i': i }}>
          <button type="button" onClick={() => openNote(note.id)} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }}>
            <img className="note-card note-card-img" onMouseMove={tilt} onMouseLeave={untilt} src={topicImg(note.color)} alt="" style={{ width: '100%', display: 'block' }} />
            <span style={{ fontWeight: 600 }}>{note.title}</span>
          </button>
          {note.tags.length > 0 && <div style={{ fontSize: 12, opacity: 0.7 }}>{note.tags.map((x) => `#${x}`).join(' ')}</div>}
          <div className="note-actions">
            <Button
              variant="secondary"
              aria-label={`${t('Change color')}: ${note.title}`}
              title={t('Change color')}
              aria-expanded={openId === note.id}
              onClick={() => setOpenId(openId === note.id ? null : note.id)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.6-1.2 0-2.5 1.5-2.5H17a4 4 0 0 0 4-4C21 6.500 17 3 12 3z" />
                <circle cx="7.5" cy="11" r="1" /><circle cx="12" cy="7.5" r="1" /><circle cx="16.5" cy="11" r="1" />
              </svg>
            </Button>
            <Button variant="secondary" aria-label={`${t('Edit tags')}: ${note.title}`} title={t('Edit tags')} onClick={() => editTags(note)}>#</Button>
            <Button
              variant="danger"
              aria-label={`${t('Delete subject')}: ${note.title}`}
              title={t('Delete subject')}
              onClick={() => removeNote(note)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" />
              </svg>
            </Button>
          </div>
          {openId === note.id && (
            <div role="group" aria-label={t('Subject color')} style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 8 }}>
              {Object.keys(COLORS).map((name) => (
                <button key={name} type="button" aria-label={t(name)} aria-pressed={note.color === name} onClick={() => pickColor(note.id, name)} style={{ all: 'unset', cursor: 'pointer', borderRadius: 6, padding: 2, outline: note.color === name ? '2px solid currentColor' : 'none' }}>
                  <img src={topicImg(name)} alt="" width="32" style={{ display: 'block' }} />
                </button>
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
    </>
  )
}

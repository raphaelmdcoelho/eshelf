import { useEffect, useState } from 'react'
import { Button } from '@grass-ds/react/button'
import { TextField } from '@grass-ds/react/text-field'
import { tilt, untilt } from './NotesList'
import { t } from './i18n.js'

const T = () => AbortSignal.timeout(8000)

// Pages not yet in any note. Opening one fetches its content.
export default function PagesList({ onOpen }) {
  const [pages, setPages] = useState(null)
  const [error, setError] = useState('')
  const [name, setName] = useState(null) // new page being named
  const [mv, setMv] = useState(null) // page being moved into a note: { page, notes, noteId }

  useEffect(() => {
    fetch('/api/pages', { signal: T() })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
      .then(setPages)
      .catch(() => setError(t('Could not load pages.')))
  }, [])

  const open = (id) =>
    fetch(`/api/pages/${id}`, { signal: T() })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
      .then(onOpen)
      .catch(() => setError(t('Could not open the page.')))

  const add = async (e) => {
    e.preventDefault()
    const title = name.trim()
    if (!title) return
    try {
      const res = await fetch('/api/pages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title }), signal: T() })
      if (!res.ok) throw new Error(res.status)
      const { id } = await res.json()
      onOpen({ id, title, content: { strokes: [], texts: [] } })
    } catch {
      setError(t('Could not create the page.'))
    }
  }

  const openMove = (p) =>
    fetch('/api/notes', { signal: T() })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
      .then((notes) => setMv({ page: p, notes, noteId: notes[0]?.id ?? '' }))
      .catch(() => setError(t('Could not load subjects.')))

  // Same move as the editor's "Add to note": append as a new item, then delete the page.
  const move = async (e) => {
    e.preventDefault()
    const { page, noteId } = mv
    try {
      const get = (url) => fetch(url, { signal: T() }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
      const [note, full] = await Promise.all([get(`/api/notes/${noteId}`), get(`/api/pages/${page.id}`)])
      const items = [...(note.content.items ?? []), { title: page.title, pages: [full.content] }]
      const put = await fetch(`/api/notes/${noteId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: note.title, content: { ...note.content, items } }), signal: T() })
      if (!put.ok) throw new Error(put.status)
      await fetch(`/api/pages/${page.id}`, { method: 'DELETE', signal: T() })
      setPages(pages.filter((x) => x.id !== page.id))
      setMv(null)
    } catch {
      setError(t('Could not add to subject.'))
    }
  }

  const remove = async (p) => {
    if (!confirm(`${t('Delete this page? This cannot be undone.')}\n"${p.title}"`)) return
    try {
      const res = await fetch(`/api/pages/${p.id}`, { method: 'DELETE', signal: T() })
      if (!res.ok && res.status !== 404) throw new Error(res.status)
      setPages(pages.filter((x) => x.id !== p.id))
    } catch {
      setError(t('Could not delete the page.'))
    }
  }

  return (
    <>
      <div style={{ marginBottom: 32 }}>
        <Button onClick={() => setName('')}>{t('Add new page')}</Button>
      </div>
      {name !== null && (
        <dialog ref={(d) => d && !d.open && d.showModal()} aria-labelledby="page-title" onClose={() => setName(null)} style={{ position: 'fixed', inset: 0, margin: 'auto', minWidth: 320, padding: 24, border: '1px solid var(--gr-color-border-default)', borderRadius: 'var(--gr-radius-surface)', background: 'var(--gr-color-background-default, Canvas)', color: 'inherit' }}>
          <form onSubmit={add} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 id="page-title" style={{ margin: 0 }}>{t('New page')}</h2>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {t('Page Name')}
              <TextField autoFocus maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button type="button" variant="secondary" onClick={() => setName(null)}>{t('Cancel')}</Button>
              <Button type="submit" disabled={!name.trim()}>{t('Create')}</Button>
            </div>
          </form>
        </dialog>
      )}
      {mv && (
        <dialog ref={(d) => d && !d.open && d.showModal()} aria-labelledby="move-title" onClose={() => setMv(null)} style={{ position: 'fixed', inset: 0, margin: 'auto', minWidth: 320, padding: 24, border: '1px solid var(--gr-color-border-default)', borderRadius: 'var(--gr-radius-surface)', background: 'var(--gr-color-background-default, Canvas)', color: 'inherit' }}>
          <form onSubmit={move} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 id="move-title" style={{ margin: 0 }}>{t('Add to subject')}</h2>
            {mv.notes.length === 0 ? <p>{t('No subjects yet. Create one in a binder first.')}</p> : (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {t('Subject')}
                <select value={mv.noteId} onChange={(e) => setMv({ ...mv, noteId: e.target.value })} style={{ font: 'inherit', padding: 8, borderRadius: 'var(--gr-radius-surface)' }}>
                  {mv.notes.map((n) => <option key={n.id} value={n.id}>{n.binder} / {n.title}</option>)}
                </select>
              </label>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button type="button" variant="secondary" onClick={() => setMv(null)}>{t('Cancel')}</Button>
              <Button type="submit" disabled={!mv.notes.length}>{t('Add')}</Button>
            </div>
          </form>
        </dialog>
      )}
      {error && <p role="alert">{error}</p>}
      {!pages ? error ? null : <p>{t('Loading pages…')}</p> : pages.length === 0 ? <p>{t('No unbound pages yet.')}</p> : (
        <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '48px 16px' }}>
          {pages.map((p, i) => (
            <li key={p.id} className="note-item" style={{ '--i': i }}>
              <button type="button" onClick={() => open(p.id)} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }}>
                <img className="note-card note-card-img" onMouseMove={tilt} onMouseLeave={untilt} src="/page.png" alt="" style={{ width: '100%', display: 'block' }} />
                <span style={{ fontWeight: 600 }}>{p.title}</span>
              </button>
              <div className="note-actions">
                <Button variant="secondary" aria-label={`${t('Add to subject')}: ${p.title}`} title={t('Add to subject')} onClick={() => openMove(p)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </Button>
                <Button variant="danger" aria-label={`${t('Delete page')}: ${p.title}`} title={t('Delete page')} onClick={() => remove(p)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" /></svg>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

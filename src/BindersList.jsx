import { useEffect, useState } from 'react'
import { Button } from '@grass-ds/react/button'
import { TextField } from '@grass-ds/react/text-field'
import { tilt, untilt } from './NotesList'
import { t } from './i18n.js'

const TIMEOUT = () => AbortSignal.timeout(8000)
const JSON_HEADERS = { 'Content-Type': 'application/json' }
const COLORS = ['blue', 'red', 'yellow']
const icon = (d) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
)

export default function BindersList({ onOpen }) {
  const [binders, setBinders] = useState(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(null) // new binder being named: { title, color }
  const [pickId, setPickId] = useState(null) // binder whose color picker is shown

  useEffect(() => {
    fetch('/api/binders', { signal: TIMEOUT() })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
      .then(setBinders)
      .catch(() => setError(t('Could not load binders.')))
  }, [])

  // Close the color picker on any click outside its binder.
  useEffect(() => {
    if (!pickId) return
    const close = (e) => !e.target.closest(`[data-binder-id="${pickId}"]`) && setPickId(null)
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [pickId])

  const call = async (url, method, body) => {
    setError('')
    try {
      const res = await fetch(url, { method, headers: JSON_HEADERS, body: body && JSON.stringify(body), signal: TIMEOUT() })
      if (!res.ok && res.status !== 404) throw new Error(res.status)
      return res.json()
    } catch {
      setError(t('Something went wrong, please try again.'))
    }
  }

  const add = async (e) => {
    e.preventDefault()
    const title = form.title.trim()
    if (!title) return
    const created = await call('/api/binders', 'POST', { title, color: form.color })
    if (created) {
      setBinders([{ id: created.id, title, color: form.color }, ...binders])
      setForm(null)
    }
  }

  const recolor = async (b, color) => {
    setPickId(null)
    if (await call(`/api/binders/${b.id}`, 'PATCH', { color })) setBinders(binders.map((x) => (x.id === b.id ? { ...x, color } : x)))
  }

  const picker = (current, onPick, label) => (
    <div role="group" aria-label={label} style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 8 }}>
      {COLORS.map((c) => (
        <button key={c} type="button" aria-label={t(c)} aria-pressed={current === c} onClick={() => onPick(c)} style={{ all: 'unset', cursor: 'pointer', borderRadius: 6, padding: 2, outline: current === c ? '2px solid currentColor' : 'none' }}>
          <img src={`/binder-${c}.png`} alt="" width="32" style={{ display: 'block' }} />
        </button>
      ))}
    </div>
  )

  const rename = async (b) => {
    const title = prompt(t('Binder name'), b.title)?.trim()
    if (!title || title === b.title) return
    if (await call(`/api/binders/${b.id}`, 'PATCH', { title })) setBinders(binders.map((x) => (x.id === b.id ? { ...x, title } : x)))
  }

  const remove = async (b) => {
    if (!confirm(`${t('Delete this binder and all its subjects? This cannot be undone.')}\n"${b.title}"`)) return
    if (await call(`/api/binders/${b.id}`, 'DELETE')) setBinders(binders.filter((x) => x.id !== b.id))
  }

  return (
    <>
      <div style={{ marginBottom: 32 }}>
        <Button onClick={() => setForm({ title: '', color: 'blue' })} disabled={!binders}>{t('Add new binder')}</Button>
      </div>
      {form && (
        <dialog ref={(d) => d && !d.open && d.showModal()} aria-labelledby="binder-title" onClose={() => setForm(null)} style={{ position: 'fixed', inset: 0, margin: 'auto', minWidth: 320, padding: 24, border: '1px solid var(--gr-color-border-default)', borderRadius: 'var(--gr-radius-surface)', background: 'var(--gr-color-background-default, Canvas)', color: 'inherit' }}>
          <form onSubmit={add} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 id="binder-title" style={{ margin: 0 }}>{t('New binder')}</h2>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {t('Binder Name')}
              <TextField autoFocus maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </label>
            {picker(form.color, (color) => setForm({ ...form, color }), t('Binder color'))}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button type="button" variant="secondary" onClick={() => setForm(null)}>{t('Cancel')}</Button>
              <Button type="submit" disabled={!form.title.trim()}>{t('Create')}</Button>
            </div>
          </form>
        </dialog>
      )}
      {error && <p role="alert">{error}</p>}
      {!binders ? error ? null : <p>{t('Loading binders…')}</p> : binders.length === 0 ? <p>{t('No binders created yet.')}</p> : (
        <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '48px 16px' }}>
          {binders.map((b, i) => (
            <li key={b.id} className="note-item" data-binder-id={b.id} style={{ '--i': i }}>
              <button type="button" onClick={() => onOpen(b)} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }}>
                <img className="note-card note-card-img" onMouseMove={tilt} onMouseLeave={untilt} src={`/binder-${b.color}.png`} alt="" style={{ width: '100%', display: 'block' }} />
                <span style={{ fontWeight: 600 }}>{b.title}</span>
              </button>
              <div className="note-actions">
                <Button variant="secondary" aria-label={`${t('Change color')}: ${b.title}`} title={t('Change color')} aria-expanded={pickId === b.id} onClick={() => setPickId(pickId === b.id ? null : b.id)}>
                  {icon('M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.6-1.2 0-2.5 1.5-2.5H17a4 4 0 0 0 4-4C21 6.500 17 3 12 3z')}
                </Button>
                <Button variant="secondary" aria-label={`${t('Rename binder')}: ${b.title}`} title={t('Rename binder')} onClick={() => rename(b)}>
                  {icon('M12 20h9M16.5 3.500a2.100 2.100 0 0 1 3 3L7 19l-4 1 1-4z')}
                </Button>
                <Button variant="danger" aria-label={`${t('Delete binder')}: ${b.title}`} title={t('Delete binder')} onClick={() => remove(b)}>
                  {icon('M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6')}
                </Button>
              </div>
              {pickId === b.id && picker(b.color, (c) => recolor(b, c), t('Binder color'))}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

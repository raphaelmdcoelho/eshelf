import { useEffect, useState } from 'react'
import { Badge } from '@grass-ds/react/badge'
import { Button } from '@grass-ds/react/button'
import { TextField } from '@grass-ds/react/text-field'
import { t, getLang } from './i18n.js'

const T = () => AbortSignal.timeout(8000)
const api = (url, method = 'GET', body) =>
  fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body && JSON.stringify(body), signal: T() })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const today = () => iso(new Date())
// Local-time date math (no UTC shift): start + i * every days.
const recurDates = (start, every, times) => {
  const [y, m, d] = start.split('-').map(Number)
  return Array.from({ length: times }, (_, i) => iso(new Date(y, m - 1, d + i * every)))
}
const show = (date) => new Date(`${date}T00:00`).toLocaleDateString(getLang())
const field = { display: 'flex', flexDirection: 'column', gap: 4 }

const Calendar = ({ month, setMonth, reviews }) => {
  const y = month.getFullYear(), m = month.getMonth()
  const lead = month.getDay(), days = new Date(y, m + 1, 0).getDate()
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => iso(new Date(y, m, i + 1)))]
  const by = Object.groupBy(reviews, (r) => r.date)
  const cell = { border: '1px solid var(--gr-color-border-default)', minHeight: 84, padding: 4, fontSize: 13, overflow: 'hidden', minWidth: 0 }
  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
        <Button variant="secondary" aria-label={t('Previous month')} onClick={() => setMonth(new Date(y, m - 1, 1))}>‹</Button>
        <h2 style={{ margin: 0, flex: 1, textAlign: 'center', textTransform: 'capitalize' }}>{month.toLocaleDateString(getLang(), { month: 'long', year: 'numeric' })}</h2>
        <Button variant="secondary" aria-label={t('Next month')} onClick={() => setMonth(new Date(y, m + 1, 1))}>›</Button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
        {Array.from({ length: 7 }, (_, i) => <b key={i} style={{ textAlign: 'center', padding: 4 }}>{new Date(2023, 0, 1 + i).toLocaleDateString(getLang(), { weekday: 'short' })}</b>)}
        {cells.map((d, i) => d ? (
          <div key={d} style={{ ...cell, background: d === today() ? 'var(--gr-color-surface-raised)' : undefined }}>
            <b>{+d.slice(8)}</b>
            {(by[d] ?? []).map((r) => (
              <div key={r.id} title={r.title} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: r.done ? 'line-through' : 'none', color: !r.done && d < today() ? 'var(--gr-color-text-danger, crimson)' : 'inherit' }}>{r.title}</div>
            ))}
          </div>
        ) : <div key={i} />)}
      </div>
    </div>
  )
}

export default function Schedule() {
  const [reviews, setReviews] = useState(null)
  const [routines, setRoutines] = useState([])
  const [items, setItems] = useState({ note: [], page: [] })
  const [error, setError] = useState('')
  const [view, setView] = useState('calendar') // 'calendar' | 'form'
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [target, setTarget] = useState('') // 'note:3' | 'page:7'
  const [mode, setMode] = useState('dates') // 'dates' | 'recurring'
  const [dates, setDates] = useState([today()])
  const [routineId, setRoutineId] = useState('')
  const [start, setStart] = useState(today())
  const [draft, setDraft] = useState({ title: '', everyDays: 7, times: 3 })

  const load = () =>
    Promise.all([api('/api/reviews'), api('/api/routines'), api('/api/notes'), api('/api/pages')])
      .then(([r, ro, notes, pages]) => { setReviews(r); setRoutines(ro); setItems({ note: notes, page: pages }) })
      .catch(() => setError(t('Could not load the schedule.')))
  useEffect(() => { load() }, [])

  const run = (p) => p.then(load).catch(() => setError(t('Something went wrong, please try again.')))
  const routine = routines.find((r) => String(r.id) === routineId)
  const chosen = mode === 'dates' ? [...new Set(dates.filter(Boolean))] : routine && start ? recurDates(start, routine.everyDays, routine.times) : []
  const [kind, id] = target.split(':')

  const schedule = (e) => {
    e.preventDefault()
    setError('')
    run(api('/api/reviews', 'POST', { target: kind, targetId: Number(id), dates: chosen }).then(() => setView('calendar')))
  }
  const addRoutine = (e) => {
    e.preventDefault()
    setError('')
    run(api('/api/routines', 'POST', { ...draft, everyDays: Number(draft.everyDays), times: Number(draft.times) }).then(() => setDraft({ title: '', everyDays: 7, times: 3 })))
  }

  const box = { border: '1px solid var(--gr-color-border-default)', borderRadius: 'var(--gr-radius-surface)', padding: 16, marginBottom: 24, background: 'var(--gr-color-surface-raised)' }
  return (
    <div style={{ maxWidth: 760, margin: '0 auto', textAlign: 'left' }}>
      {error && <p role="alert">{error}</p>}

      {view === 'calendar' ? (
        <>
          <div style={{ marginBottom: 16 }}><Button onClick={() => setView('form')}>{t('Schedule a review')}</Button></div>
          <Calendar month={month} setMonth={setMonth} reviews={reviews ?? []} />
          <h2>{t('Upcoming reviews')}</h2>
          {!reviews ? error ? null : <p>{t('Loading…')}</p> : reviews.length === 0 ? <p>{t('No reviews scheduled yet.')}</p> : (
            <ul style={{ listStyle: 'none', padding: 0 }}>
              {reviews.map((r) => (
                <li key={r.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0' }}>
                  <input type="checkbox" aria-label={t('Done')} checked={!!r.done} onChange={(e) => run(api(`/api/reviews/${r.id}`, 'PATCH', { done: e.target.checked }))} />
                  <span style={{ flex: 1, textDecoration: r.done ? 'line-through' : 'none', color: !r.done && r.date < today() ? 'var(--gr-color-text-danger, crimson)' : 'inherit' }}>
                    <b>{show(r.date)}</b> — {r.title} <Badge>{t(r.target === 'note' ? 'Subject' : 'Unbound page')}</Badge>{' '}
                    {r.done ? <Badge variant="success">{t('Done')}</Badge> : r.date < today() ? <Badge variant="danger">{t('Overdue')}</Badge> : r.date === today() ? <Badge variant="warning">{t('Today')}</Badge> : null}
                  </span>
                  <Button type="button" variant="secondary" aria-label={t('Remove review')} onClick={() => run(api(`/api/reviews/${r.id}`, 'DELETE'))}>×</Button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
      <>
      <div style={{ marginBottom: 16 }}><Button variant="secondary" onClick={() => setView('calendar')}>← {t('Back to calendar')}</Button></div>
      <form onSubmit={schedule} style={{ ...box, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0 }}>{t('Schedule a review')}</h2>
        <label style={field}>
          {t('Subject or unbound page')}
          <select value={target} onChange={(e) => setTarget(e.target.value)} required>
            <option value="" disabled>{t('Select…')}</option>
            <optgroup label={t('Subjects')}>{items.note.map((n) => <option key={n.id} value={`note:${n.id}`}>{n.binder} / {n.title}</option>)}</optgroup>
            <optgroup label={t('Unbound pages')}>{items.page.map((p) => <option key={p.id} value={`page:${p.id}`}>{p.title}</option>)}</optgroup>
          </select>
        </label>
        <div role="group" aria-label={t('Schedule type')} style={{ display: 'flex', gap: 8 }}>
          <Button type="button" variant={mode === 'dates' ? 'primary' : 'secondary'} onClick={() => setMode('dates')}>{t('Pick dates')}</Button>
          <Button type="button" variant={mode === 'recurring' ? 'primary' : 'secondary'} onClick={() => setMode('recurring')}>{t('Recurring schedule')}</Button>
        </div>
        {mode === 'dates' ? (
          <>
            {dates.map((d, i) => (
              <div key={i} style={{ display: 'flex', gap: 8 }}>
                <input type="date" aria-label={`${t('Review date')} ${i + 1}`} value={d} required onChange={(e) => setDates(dates.map((x, j) => (j === i ? e.target.value : x)))} />
                {dates.length > 1 && <Button type="button" variant="secondary" aria-label={t('Remove date')} onClick={() => setDates(dates.filter((_, j) => j !== i))}>×</Button>}
              </div>
            ))}
            <div><Button type="button" variant="secondary" onClick={() => setDates([...dates, ''])}>{t('Add date')}</Button></div>
          </>
        ) : (
          <>
            <label style={field}>
              {t('Recurring schedule')}
              <select value={routineId} onChange={(e) => setRoutineId(e.target.value)} required>
                <option value="" disabled>{t('Select…')}</option>
                {routines.map((r) => <option key={r.id} value={r.id}>{r.title} ({t('every')} {r.everyDays} {t('days')}, {r.times}×)</option>)}
              </select>
            </label>
            <label style={field}>
              {t('Start date')}
              <input type="date" value={start} required onChange={(e) => setStart(e.target.value)} />
            </label>
          </>
        )}
        {chosen.length > 0 && <p style={{ margin: 0 }}>{chosen.map(show).join(', ')} ({chosen.length}×)</p>}
        <div><Button type="submit" disabled={!target || !chosen.length}>{t('Schedule')}</Button></div>
      </form>

      <form onSubmit={addRoutine} style={{ ...box, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0 }}>{t('Recurring schedules')}</h2>
        {routines.length === 0 && <p style={{ margin: 0 }}>{t('No recurring schedules yet.')}</p>}
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {routines.map((r) => (
            <li key={r.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0' }}>
              <span style={{ flex: 1 }}><b>{r.title}</b> — {t('every')} {r.everyDays} {t('days')}, {r.times}×</span>
              <Button type="button" variant="danger" aria-label={`${t('Delete recurring schedule')}: ${r.title}`} onClick={() => run(api(`/api/routines/${r.id}`, 'DELETE'))}>×</Button>
            </li>
          ))}
        </ul>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
          <label style={field}>{t('Name')}<TextField maxLength={200} required value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
          <label style={field}>{t('Every (days)')}<input type="number" min="1" max="365" required value={draft.everyDays} onChange={(e) => setDraft({ ...draft, everyDays: e.target.value })} style={{ width: 90 }} /></label>
          <label style={field}>{t('Times')}<input type="number" min="1" max="100" required value={draft.times} onChange={(e) => setDraft({ ...draft, times: e.target.value })} style={{ width: 90 }} /></label>
          <Button type="submit" disabled={!draft.title.trim()}>{t('Create')}</Button>
        </div>
      </form>

      </>
      )}
    </div>
  )
}

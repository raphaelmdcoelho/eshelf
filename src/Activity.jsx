import { useEffect, useState } from 'react'
import { Card } from '@grass-ds/react/card'
import { t, getLang } from './i18n.js'

const SERIES = [['binders', 'Binders', 'var(--gr-color-primary, #2563eb)'], ['notes', 'Subjects', '#d97706'], ['pages', 'Unbound pages', '#059669']]
const REVIEWED = [['notesReviewed', 'Subjects reviewed', '#7c3aed'], ['pagesReviewed', 'Unbound pages reviewed', '#db2777']]
// Last 12 months, oldest first, as 'YYYY-MM'.
const months = () => Array.from({ length: 12 }, (_, i) => {
  const d = new Date(new Date().getFullYear(), new Date().getMonth() - 11 + i, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
})

export default function Activity() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(false)
  useEffect(() => {
    fetch('/api/activity', { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData, () => setErr(true))
  }, [])
  if (err) return <p role="alert">{t('Could not load activity.')}</p>
  if (!data) return <p>{t('Loading activity…')}</p>
  const ms = months()
  const count = (k, m) => data[k].find((r) => r.month === m)?.n ?? 0
  const max = Math.max(1, ...SERIES.flatMap(([k]) => ms.map((m) => count(k, m))))
  const rmax = Math.max(1, ...REVIEWED.flatMap(([k]) => ms.map((m) => count(k, m))))
  // Line chart in a 0..100 viewBox; x at each month's column centre.
  const pt = (k, i, m) => `${((i + 0.5) / ms.length) * 100},${100 - (count(k, m) / rmax) * 90 - 5}`
  return (
    <section aria-label={t('Activity')} style={{ display: 'grid', gap: 16 }}>
      <Card variant="outlined">
        <Card.Header><Card.Title>{t('Created per month')}</Card.Title></Card.Header>
        <Card.Body>
      <div style={{ display: 'flex', gap: 16, marginBottom: 12 }}>
        {SERIES.map(([k, label, color]) => (
          <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <i style={{ width: 12, height: 12, background: color, display: 'inline-block' }} />{t(label)}
          </span>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', height: 220, borderBottom: '1px solid var(--gr-color-border-default)' }}>
        {ms.map((m) => (
          <div key={m} style={{ flex: 1, display: 'flex', gap: 2, alignItems: 'flex-end', height: '100%' }}>
            {SERIES.map(([k, label, color]) => (
              <div key={k} title={`${t(label)}: ${count(k, m)}`} style={{ flex: 1, height: `${(count(k, m) / max) * 100}%`, background: color, minHeight: count(k, m) ? 2 : 0, position: 'relative' }}>
                <span style={{ position: 'absolute', bottom: '100%', width: '100%', textAlign: 'center', fontSize: 11 }}>{count(k, m) || ''}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        {ms.map((m) => {
          const [y, mo] = m.split('-').map(Number)
          return <span key={m} style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>{new Date(y, mo - 1, 1).toLocaleDateString(getLang(), { month: 'short' })}</span>
        })}
      </div>
        </Card.Body>
      </Card>
      <Card variant="outlined">
        <Card.Header><Card.Title>{t('Reviewed per month')}</Card.Title></Card.Header>
        <Card.Body>
      <div style={{ display: 'flex', gap: 16, marginBottom: 12 }}>
        {REVIEWED.map(([k, label, color]) => (
          <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <i style={{ width: 12, height: 12, background: color, display: 'inline-block' }} />{t(label)}
          </span>
        ))}
      </div>
      <svg role="img" aria-label={t('Reviewed per month')} viewBox="0 0 100 100" preserveAspectRatio="none" style={{ width: '100%', height: 180, borderBottom: '1px solid var(--gr-color-border-default)' }}>
        {REVIEWED.map(([k, label, color]) => (
          <g key={k}>
            <polyline fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" points={ms.map((m, i) => pt(k, i, m)).join(' ')} />
            {ms.map((m, i) => { const [x, y] = pt(k, i, m).split(','); return <circle key={m} cx={x} cy={y} r="1.2" fill={color} vectorEffect="non-scaling-stroke"><title>{`${t(label)}: ${count(k, m)}`}</title></circle> })}
          </g>
        ))}
      </svg>
      <div style={{ display: 'flex', gap: 8 }}>
        {ms.map((m) => {
          const [y, mo] = m.split('-').map(Number)
          return <span key={m} style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>{new Date(y, mo - 1, 1).toLocaleDateString(getLang(), { month: 'short' })}</span>
        })}
      </div>
        </Card.Body>
      </Card>
    </section>
  )
}

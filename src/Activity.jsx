import { useEffect, useState } from 'react'
import { t, getLang } from './i18n.js'

const SERIES = [['binders', 'Binders', 'var(--gr-color-primary, #2563eb)'], ['notes', 'Notes', '#d97706'], ['pages', 'Pages', '#059669']]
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
  return (
    <section aria-label={t('Activity')}>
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
              <div key={k} title={`${label}: ${count(k, m)}`} style={{ flex: 1, height: `${(count(k, m) / max) * 100}%`, background: color, minHeight: count(k, m) ? 2 : 0, position: 'relative' }}>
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
    </section>
  )
}

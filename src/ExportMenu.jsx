import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@grass-ds/react/button'
import { Page } from './NoteEditor.jsx'
import { t } from './i18n.js'
import { styles, toImage } from './image.js'

// Export button with its PDF / JPEG / PNG menu. The sheets are laid out off screen; for PDF the browser's print dialog saves them,
// one per printed page, and for JPEG and PNG each is drawn to a file of its own. Neither needs a library. `sheets`: [{ heading, page }].
const SIZE = 'calc(34px + 2 * var(--gr-border-width))' // the toolbar bar's height
const safe = (s) => s.replace(/[\\/:*?"<>|]/g, '-')
const download = (blob, name) => {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export default function ExportMenu({ name, sheets, disabled }) {
  const [open, setOpen] = useState(false)
  const [job, setJob] = useState(null) // { type: 'pdf' | 'jpeg' | 'png', host: the off-screen container } while exporting
  const start = (type) => {
    const host = document.createElement('div')
    host.className = 'print-root'
    document.body.prepend(host) // first, so its svg defs (the pencil filter) win over the hidden editor's
    setOpen(false)
    setJob({ type, host })
  }
  // Close the menu on any press outside it.
  useEffect(() => {
    if (!open) return
    const close = (e) => !e.target.closest('[data-export]') && setOpen(false)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  const latest = useRef()
  latest.current = { name, sheets }
  useEffect(() => {
    if (!job) return
    const { type, host } = job, root = document.documentElement, theme = root.dataset.theme, title = document.title
    const done = () => setJob(null)
    let cancelled = false
    root.dataset.theme = 'light' // paper is white
    if (type === 'pdf') {
      document.title = latest.current.name // the dialog's suggested file name
      window.addEventListener('afterprint', done)
      // print once the pictures are in; a broken one must not block the export
      Promise.all([...host.querySelectorAll('img')].map((im) => im.decode().catch(() => {})))
        .then(() => requestAnimationFrame(() => !cancelled && window.print()))
    } else {
      const save = async () => {
        await new Promise(requestAnimationFrame) // the sheets frame themselves after their first render
        const { name, sheets } = latest.current
        const drawn = [...host.querySelectorAll('.print-sheet')].map((el, i) => ({ svg: el.querySelector('svg'), heading: sheets[i].heading }))
          .filter(({ svg }) => svg.viewBox.baseVal.width > 16) // an empty sheet is only its margin
        if (!drawn.length) return window.alert(t('Nothing to export.'))
        const css = await styles()
        for (const { svg, heading } of drawn) {
          const blob = await toImage(svg, css, type)
          if (cancelled) return
          download(blob, `${safe(sheets.length > 1 ? `${name} - ${heading.replace('/', 'of')}` : name)}.${type === 'jpeg' ? 'jpg' : type}`)
        }
      }
      save().catch(() => window.alert(t('Could not export the image.'))).finally(() => !cancelled && done())
    }
    return () => {
      cancelled = true
      window.removeEventListener('afterprint', done)
      root.dataset.theme = theme
      document.title = title
      host.remove()
    }
  }, [job])
  return (
    <div data-export style={{ position: 'relative', flex: 'none' }} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <Button type="button" variant="secondary" aria-label={t('Export')} title={t('Export')} aria-haspopup="menu" aria-expanded={open} disabled={disabled || !!job} onClick={() => setOpen(!open)} style={{ boxSizing: 'border-box', width: SIZE, height: SIZE, minHeight: 0, padding: 0, display: 'grid', placeItems: 'center' }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 17v4h16v-4" /></svg>
      </Button>
      {open && (
        <div role="menu" style={{ position: 'absolute', top: '100%', right: 0, marginTop: 4, display: 'flex', flexDirection: 'column', gap: 4, padding: 4, background: 'var(--gr-color-surface-raised)', border: '1px solid var(--gr-color-border-default)', borderRadius: 'var(--gr-radius-surface)', zIndex: 10 }}>
          {[['pdf', 'PDF'], ['jpeg', 'JPEG'], ['png', 'PNG']].map(([type, label]) => (
            <Button key={type} type="button" role="menuitem" variant="secondary" onClick={() => start(type)} style={{ fontSize: '0.8125rem' }}>{label}</Button>
          ))}
        </div>
      )}
      {job && createPortal(sheets.map((s, i) => (
        <section key={i} className="print-sheet">
          <h1>{s.heading}</h1>
          <Page print page={s.page} tool="hand" />
        </section>
      )), job.host)}
    </div>
  )
}

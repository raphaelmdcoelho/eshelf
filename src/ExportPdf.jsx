import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@grass-ds/react/button'
import { Page } from './NoteEditor.jsx'
import { t } from './i18n.js'

// Export PDF: the sheets are laid out off screen, one per printed page, and the browser's print dialog saves them as PDF,
// so lines and text stay vectors and no PDF library is needed. `sheets`: [{ heading, page }].
export default function ExportPdf({ name, sheets, ...button }) {
  const [host, setHost] = useState(null) // the print container while exporting, else null
  const start = () => {
    const el = document.createElement('div')
    el.className = 'print-root'
    document.body.prepend(el) // first, so its svg defs (the pencil filter) win over the hidden editor's
    setHost(el)
  }
  const latest = useRef()
  latest.current = name
  useEffect(() => {
    if (!host) return
    const root = document.documentElement, theme = root.dataset.theme, title = document.title
    const done = () => setHost(null)
    let cancelled = false
    root.dataset.theme = 'light' // paper is white
    document.title = latest.current // the dialog's suggested file name
    window.addEventListener('afterprint', done)
    // print once the pictures are in; a broken one must not block the export
    Promise.all([...host.querySelectorAll('img')].map((im) => im.decode().catch(() => {})))
      .then(() => requestAnimationFrame(() => !cancelled && window.print()))
    return () => {
      cancelled = true
      window.removeEventListener('afterprint', done)
      root.dataset.theme = theme
      document.title = title
      host.remove()
    }
  }, [host])
  return (
    <>
      <Button type="button" variant="secondary" onClick={start} {...button}>{t('Export PDF')}</Button>
      {host && createPortal(sheets.map((s, i) => (
        <section key={i} className="print-sheet">
          <h1>{s.heading}</h1>
          <Page print page={s.page} tool="hand" />
        </section>
      )), host)}
    </>
  )
}

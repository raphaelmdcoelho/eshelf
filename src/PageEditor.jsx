import { useEffect, useRef, useState } from 'react'
import { Button } from '@grass-ds/react/button'
import { Breadcrumb } from '@grass-ds/react/breadcrumb'
import { Page, Tools, ZoomBar, useHistory } from './NoteEditor.jsx'
import ExportPdf from './ExportPdf.jsx'
import { t } from './i18n.js'

const T = () => AbortSignal.timeout(8000)
const J = { 'Content-Type': 'application/json' }
const ok = (res) => (res.ok ? res : Promise.reject(new Error(res.status)))

// An unbound page: a single canvas with a display name, autosaved. "Add to note" moves it into a note as a new item.
export default function PageEditor({ initial, onBack }) {
  const [title, setTitle] = useState(initial.title)
  const [content, setContent] = useState(initial.content)
  const [zoom, setZoom] = useState(1)
  const [tool, setTool] = useState('draw')
  const [dash, setDash] = useState('solid')
  const [rubSize, setRubSize] = useState(10)
  const [stickerType, setStickerType] = useState('markdown')
  const [grid, setGrid] = useState(false)
  const [smooth, setSmooth] = useState('smooth')
  const [weight, setWeight] = useState(3)
  const [radius, setRadius] = useState(0)
  const [shapeKind, setShapeKind] = useState('rectangle')
  const [arrowKind, setArrowKind] = useState('none')
  const [color, setColor] = useState('currentColor')
  const [sel, setSel] = useState(null) // element selected with the move tool, reported by Page
  const [status, setStatus] = useState('')
  const [notes, setNotes] = useState(null) // null = dialog closed
  const [noteId, setNoteId] = useState('')

  const history = useHistory(content, setContent, initial.id)

  const latest = useRef()
  latest.current = { title, content }
  const lastSaved = useRef(JSON.stringify(latest.current))
  const persist = () => {
    const snap = JSON.stringify(latest.current)
    if (snap === lastSaved.current || !title.trim()) return
    lastSaved.current = snap
    fetch(`/api/pages/${initial.id}`, { method: 'PUT', headers: J, body: snap, signal: T() })
      .then(ok)
      .then(() => setStatus(t('Saved.')))
      .catch(() => { lastSaved.current = ''; setStatus(t('Could not save.')) })
  }
  useEffect(() => {
    const t = setTimeout(persist, 800)
    return () => clearTimeout(t)
  }, [title, content])
  useEffect(() => persist, [])

  const openDialog = () =>
    fetch('/api/notes', { signal: T() }).then(ok).then((r) => r.json()).then((n) => { setNotes(n); setNoteId(n[0]?.id ?? '') }).catch(() => setStatus(t('Could not load notes.')))

  const addToNote = async (e) => {
    e.preventDefault()
    try {
      const note = await fetch(`/api/notes/${noteId}`, { signal: T() }).then(ok).then((r) => r.json())
      const items = [...(note.content.items ?? []), { title: title.trim(), pages: [content] }]
      await fetch(`/api/notes/${noteId}`, { method: 'PUT', headers: J, body: JSON.stringify({ title: note.title, content: { ...note.content, items } }), signal: T() }).then(ok)
      lastSaved.current = JSON.stringify(latest.current) // nothing left to autosave
      await fetch(`/api/pages/${initial.id}`, { method: 'DELETE', signal: T() })
      onBack()
    } catch {
      setStatus(t('Could not add to note.'))
    }
  }

  return (
    <div className="over" style={{ paddingBottom: 72 }}>
            <div style={{ display: 'flex', position: 'relative', gap: 24, alignItems: 'center', marginBottom: 16, width: '100vw', marginInline: 'calc(50% - 50vw)', paddingInline: 16, boxSizing: 'border-box' }}>
      <label style={{ display: 'flex', flexDirection: 'column', flex: '0 0 220px', textAlign: 'left', lineHeight: 1, fontSize: '0.75em' }}>
        {t('Page Name')}
        <input
          value={title}
          maxLength={200}
          aria-label={t('Page name')}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => !title.trim() && setTitle(initial.title)}
          onFocus={(e) => (e.target.style.borderBottomColor = 'currentColor')}
          onBlurCapture={(e) => (e.target.style.borderBottomColor = 'transparent')}
          style={{ margin: 0, padding: 0, font: 'inherit', lineHeight: 1.1, fontSize: '1.5em', fontWeight: 700, color: 'inherit', background: 'transparent', border: 0, borderBottom: '2px solid transparent', width: '100%' }}
        />
      </label>
      <Breadcrumb aria-label="Breadcrumb" style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}>
        <Breadcrumb.List>
          <Breadcrumb.Item>
            <Breadcrumb.Link as="button" type="button" onClick={onBack}>{t('Unbinded')}</Breadcrumb.Link>
          </Breadcrumb.Item>
          <Breadcrumb.Item>
            <Breadcrumb.Link aria-current="page">{title || t('Page')}</Breadcrumb.Link>
          </Breadcrumb.Item>
        </Breadcrumb.List>
      </Breadcrumb>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 16 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Tools {...{ sel, radius, setRadius, tool, setTool, smooth, setSmooth, weight, setWeight, dash, setDash, stickerType, setStickerType, rubSize, setRubSize, shapeKind, setShapeKind, arrowKind, setArrowKind, color, setColor, grid, setGrid, history, onClear: () => history.change({ strokes: [], texts: [], links: [], shapes: [], stickers: [], paths: [] }) }} />
        </div>
        <ExportPdf name={title || t('Page')} sheets={[{ heading: title || t('Page'), page: content }]} style={{ boxSizing: 'border-box', height: 'calc(34px + 2 * var(--gr-border-width))', paddingBlock: 0, paddingInline: 12, fontSize: '0.8125rem' }} />
        {/* height = the toolbar bar's: 18px icon + 2x4px button padding + 2x4px bar padding + borders */}
        <Button onClick={openDialog} style={{ boxSizing: 'border-box', height: 'calc(34px + 2 * var(--gr-border-width))', paddingBlock: 0, paddingInline: 12, fontSize: '0.8125rem' }}>{t('Add to note')}</Button>
      </div>
      <Page radius={radius} onSelect={setSel} onTool={setTool} smooth={smooth} weight={weight} dash={dash} stickerType={stickerType} rubSize={rubSize} shapeKind={shapeKind} arrowKind={arrowKind} color={color} tool={tool} grid={grid} zoom={zoom} page={content} onChange={history.change} />
      <ZoomBar zoom={zoom} setZoom={setZoom} />
      {notes && (
        <dialog ref={(d) => d && !d.open && d.showModal()} aria-labelledby="add-to-note" onClose={() => setNotes(null)} style={{ position: 'fixed', inset: 0, margin: 'auto', minWidth: 320, padding: 24, border: '1px solid var(--gr-color-border-default)', borderRadius: 'var(--gr-radius-surface)', background: 'var(--gr-color-background-default, Canvas)', color: 'inherit' }}>
          <form onSubmit={addToNote} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 id="add-to-note" style={{ margin: 0 }}>{t('Add to note')}</h2>
            {notes.length === 0 ? <p>{t('No notes yet. Create one in a binder first.')}</p> : (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {t('Note')}
                <select value={noteId} onChange={(e) => setNoteId(e.target.value)} style={{ font: 'inherit', padding: 8, borderRadius: 'var(--gr-radius-surface)' }}>
                  {notes.map((n) => <option key={n.id} value={n.id}>{n.binder} / {n.title}</option>)}
                </select>
              </label>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button type="button" variant="secondary" onClick={() => setNotes(null)}>{t('Cancel')}</Button>
              <Button type="submit" disabled={!notes.length}>{t('Add')}</Button>
            </div>
          </form>
        </dialog>
      )}
      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 49, display: 'flex', justifyContent: 'flex-end', padding: '12px 16px', pointerEvents: 'none' }}>
        <span role="status">{status}</span>
      </div>
    </div>
  )
}

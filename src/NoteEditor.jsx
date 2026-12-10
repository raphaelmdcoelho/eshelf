import { useState } from 'react'
import { Button } from '@grass-ds/react/button'

const W = 800
const H = 500
const newPage = () => ({ strokes: [], texts: [] })

// One canvas page: freehand strokes and text labels, in SVG so it scales and themes.
function Page({ page, onChange }) {
  const [tool, setTool] = useState('draw')
  const [live, setLive] = useState(null) // stroke being drawn
  const [pending, setPending] = useState(null) // text being typed

  const point = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    return [Math.round(((e.clientX - r.left) * W) / r.width), Math.round(((e.clientY - r.top) * H) / r.height)]
  }
  const down = (e) => {
    if (tool !== 'draw') return
    e.currentTarget.setPointerCapture(e.pointerId)
    setLive([point(e)])
  }
  const move = (e) => live && setLive([...live, point(e)])
  const up = () => {
    if (live) onChange({ ...page, strokes: [...page.strokes, live] })
    setLive(null)
  }
  // Placed on click, not pointerdown: the press would otherwise steal focus from the new input and close it.
  const click = (e) => tool === 'text' && !pending && setPending(point(e))
  const commitText = (value) => {
    if (value.trim()) onChange({ ...page, texts: [...page.texts, { x: pending[0], y: pending[1], text: value.trim() }] })
    setPending(null)
  }
  const pts = (s) => s.map((p) => p.join(',')).join(' ')

  return (
    <div>
      <div role="group" aria-label="Tool" style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <Button variant={tool === 'draw' ? 'primary' : 'secondary'} aria-pressed={tool === 'draw'} onClick={() => setTool('draw')}>Draw</Button>
        <Button variant={tool === 'text' ? 'primary' : 'secondary'} aria-pressed={tool === 'text'} onClick={() => setTool('text')}>Text</Button>
        <Button variant="secondary" onClick={() => onChange(newPage())}>Clear</Button>
      </div>
      <div style={{ position: 'relative', border: '1px solid var(--gr-color-border-default)', borderRadius: 8 }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ display: 'block', width: '100%', touchAction: 'none', cursor: tool === 'draw' ? 'crosshair' : 'text' }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onClick={click}
        >
          {[...page.strokes, ...(live ? [live] : [])].map((s, i) => (
            <polyline key={i} points={pts(s)} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {page.texts.map((t, i) => (
            <text key={i} x={t.x} y={t.y} fill="currentColor" fontSize="24">{t.text}</text>
          ))}
        </svg>
        {pending && (
          <input
            autoFocus
            aria-label="Text"
            style={{ position: 'absolute', left: `${(pending[0] / W) * 100}%`, top: `${(pending[1] / H) * 100}%`, transform: 'translateY(-50%)' }}
            onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
            onBlur={(e) => commitText(e.target.value)}
          />
        )}
      </div>
    </div>
  )
}

export default function NoteEditor({ initial, onBack }) {
  const [id, setId] = useState(initial.id ?? null)
  const [title, setTitle] = useState(initial.title ?? '')
  const [items, setItems] = useState(initial.items ?? []) // summary: [{ title, pages: [page] }]
  const [newItem, setNewItem] = useState('')
  const [view, setView] = useState(null) // null = summary, else { i: item, p: page }
  const [status, setStatus] = useState('')

  const addItem = (e) => {
    e.preventDefault()
    if (!newItem.trim()) return
    setItems([...items, { title: newItem.trim(), pages: [newPage()] }])
    setNewItem('')
  }
  const addPage = (i) => {
    setItems(items.map((it, n) => (n === i ? { ...it, pages: [...it.pages, newPage()] } : it)))
    setView({ i, p: items[i].pages.length })
  }
  const setPage = (page) =>
    setItems(items.map((it, i) => (i !== view.i ? it : { ...it, pages: it.pages.map((pg, p) => (p === view.p ? page : pg)) })))

  const save = async () => {
    if (!title.trim()) return setStatus('Give the note a name first.')
    setStatus('Saving…')
    try {
      const res = await fetch(id ? `/api/notes/${id}` : '/api/notes', {
        method: id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content: { items } }),
        signal: AbortSignal.timeout(8000),
      })
      if (!res.ok) throw new Error(res.status)
      setId((await res.json()).id)
      setStatus('Saved.')
    } catch {
      setStatus('Could not save.')
    }
  }

  const item = view && items[view.i]

  return (
    <div style={{ paddingBottom: 72 }}>
      <Button variant="secondary" onClick={onBack}>← Notes</Button>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '16px 0' }}>
        Name
        <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} style={{ flex: 1, padding: 8 }} />
      </label>

      {!item ? (
        <section aria-label="Summary">
          <h2>Summary</h2>
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {items.map((it, i) => (
              <li key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                <Button variant="secondary" onClick={() => setView({ i, p: 0 })}>{it.title}</Button>
                <span>{it.pages.length} {it.pages.length === 1 ? 'page' : 'pages'}</span>
              </li>
            ))}
          </ul>
          <form onSubmit={addItem} style={{ display: 'flex', gap: 8 }}>
            <input aria-label="New summary item" placeholder="New summary item" value={newItem} onChange={(e) => setNewItem(e.target.value)} style={{ flex: 1, padding: 8 }} />
            <Button type="submit">Add item</Button>
          </form>
        </section>
      ) : (
        <section aria-label={item.title}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
            <Button variant="secondary" onClick={() => setView(null)}>← Summary</Button>
            <h2 style={{ margin: 0 }}>{item.title}</h2>
            {item.pages.map((_, p) => (
              <Button key={p} variant={p === view.p ? 'primary' : 'secondary'} aria-current={p === view.p} onClick={() => setView({ ...view, p })}>
                Page {p + 1}
              </Button>
            ))}
            <Button variant="secondary" onClick={() => addPage(view.i)}>+ Page</Button>
          </div>
          <Page key={`${view.i}-${view.p}`} page={item.pages[view.p]} onChange={setPage} />
        </section>
      )}

      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 16, padding: '12px 16px', background: 'Canvas', borderTop: '1px solid var(--gr-color-border-default)' }}>
        <span role="status">{status}</span>
        <Button onClick={save}>Save</Button>
      </div>
    </div>
  )
}

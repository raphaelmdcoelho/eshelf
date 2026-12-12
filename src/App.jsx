import { useEffect, useState } from 'react'
import { Button } from '@grass-ds/react/button'
import { Breadcrumb } from '@grass-ds/react/breadcrumb'
import NotesList from './NotesList.jsx'
import NoteEditor from './NoteEditor.jsx'

const getInitialTheme = () =>
  localStorage.getItem('theme') ??
  (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

export default function App() {
  const [theme, setTheme] = useState(getInitialTheme)
  const [editing, setEditing] = useState(null) // null = list, {} = new note, else the opened note

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }, [theme])

  // Same on every page: gray in light, the sunken (darkest) surface in dark.
  useEffect(() => {
    document.body.style.background = theme === 'light' ? 'var(--gr-palette-olive-200)' : 'var(--gr-color-surface-sunken)'
  }, [theme])

  const next = theme === 'dark' ? 'light' : 'dark'

  return (
    <>
      <nav style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', background: 'var(--gr-color-surface-raised)', width: '100vw', marginInline: 'calc(50% - 50vw)', boxSizing: 'border-box', borderBottom: '1px solid var(--gr-color-border-default)', borderRadius: '0 0 var(--gr-radius-surface) var(--gr-radius-surface)' }}>
        <h1 style={{ margin: 0, lineHeight: 0 }}><a href="/" aria-label="EShelf home" onClick={(e) => { e.preventDefault(); setEditing(null) }}><img src="/eshelf-less-colors-banner.png" alt="EShelf" style={{ display: 'block', height: 72, borderRadius: 4 }} /></a></h1>
        <Button variant="secondary" onClick={() => setTheme(next)}>
          {next === 'dark' ? 'Dark' : 'Light'}
        </Button>
      </nav>
      <main style={{ padding: 16, paddingBottom: 64 }}>
        {editing ? (
          <NoteEditor key={editing.id} initial={editing} onBack={() => setEditing(null)} />
        ) : (
          <>
            <Breadcrumb aria-label="Breadcrumb" style={{ marginBottom: 16 }}>
              <Breadcrumb.List>
                <Breadcrumb.Item>
                  <Breadcrumb.Link aria-current="page">Notes</Breadcrumb.Link>
                </Breadcrumb.Item>
              </Breadcrumb.List>
            </Breadcrumb>
            <div style={{ marginBottom: 32 }}>
              <Button onClick={() => setEditing({})}>Add new note</Button>
            </div>
            <NotesList onOpen={setEditing} />
          </>
        )}
      </main>
      <footer style={{ position: 'fixed', bottom: 0, left: 0, right: 0, background: 'var(--gr-color-surface-raised)', padding: '12px 16px', borderTop: '1px solid var(--gr-color-border-default)', borderRadius: 'var(--gr-radius-surface) var(--gr-radius-surface) 0 0' }}>
        <p style={{ margin: 0 }}>Your digital bookshelf.</p>
      </footer>
    </>
  )
}

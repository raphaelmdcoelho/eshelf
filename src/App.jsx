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

  const next = theme === 'dark' ? 'light' : 'dark'

  return (
    <>
      <nav style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid var(--gr-color-border-default)' }}>
        <h1 style={{ margin: 0 }}>EShelf</h1>
        <Button variant="secondary" onClick={() => setTheme(next)}>
          {next === 'dark' ? 'Dark' : 'Light'}
        </Button>
      </nav>
      <main style={{ padding: 16, paddingBottom: 64 }}>
        <Breadcrumb aria-label="Breadcrumb" style={{ marginBottom: 16 }}>
          <Breadcrumb.List>
            <Breadcrumb.Item>
              {editing ? (
                <Breadcrumb.Link as="button" type="button" onClick={() => setEditing(null)}>Notes</Breadcrumb.Link>
              ) : (
                <Breadcrumb.Link aria-current="page">Notes</Breadcrumb.Link>
              )}
            </Breadcrumb.Item>
            {editing && (
              <Breadcrumb.Item>
                <Breadcrumb.Link aria-current="page">{editing.title || 'New note'}</Breadcrumb.Link>
              </Breadcrumb.Item>
            )}
          </Breadcrumb.List>
        </Breadcrumb>
        {editing ? (
          <NoteEditor key={editing.id} initial={editing} onBack={() => setEditing(null)} />
        ) : (
          <>
            <img src="/eshelf-logo.png" alt="EShelf" style={{ display: 'block', height: 200, margin: '0 auto 24px', borderRadius: 8 }} />
            <div style={{ marginBottom: 32 }}>
              <Button onClick={() => setEditing({})}>Add new note</Button>
            </div>
            <NotesList onOpen={setEditing} />
          </>
        )}
      </main>
      <footer style={{ position: 'fixed', bottom: 0, left: 0, right: 0, background: 'var(--gr-color-surface-default)', padding: '12px 16px', borderTop: '1px solid var(--gr-color-border-default)' }}>
        <p style={{ margin: 0 }}>Your digital bookshelf.</p>
      </footer>
    </>
  )
}

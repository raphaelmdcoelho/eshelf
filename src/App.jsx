import { useEffect, useState } from 'react'
import { Button } from '@grass-ds/react/button'
import NotesList from './NotesList.jsx'

const getInitialTheme = () =>
  localStorage.getItem('theme') ??
  (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

export default function App() {
  const [theme, setTheme] = useState(getInitialTheme)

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
      <main style={{ padding: 16 }}>
        <p>Your digital bookshelf.</p>
        <NotesList />
      </main>
    </>
  )
}

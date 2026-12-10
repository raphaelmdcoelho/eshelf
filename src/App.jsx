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
    <main style={{ textAlign: 'center', marginTop: '20vh' }}>
      <h1>EShelf</h1>
      <p>Your digital bookshelf.</p>
      <Button variant="secondary" style={{ marginTop: 24 }} onClick={() => setTheme(next)}>
        Switch to {next} mode
      </Button>
      <NotesList />
    </main>
  )
}

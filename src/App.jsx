import { useEffect, useState } from 'react'
import { Button } from '@grass-ds/react/button'
import { Tabs } from '@grass-ds/react/tabs'
import { Breadcrumb } from '@grass-ds/react/breadcrumb'
import BindersList from './BindersList.jsx'
import NotesList from './NotesList.jsx'
import PagesList from './PagesList.jsx'
import PageEditor from './PageEditor.jsx'
import NoteEditor from './NoteEditor.jsx'
import Activity from './Activity.jsx'
import Schedule from './Schedule.jsx'
import Help from './Help.jsx'
import ReleaseNotes from './ReleaseNotes.jsx'
import { t, getLang, setLang } from './i18n.js'

const getInitialTheme = () =>
  localStorage.getItem('theme') ??
  (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

export default function App({ user }) {
  const [theme, setTheme] = useState(getInitialTheme)
  const [lang, setLangState] = useState(getLang) // changing it re-renders the whole tree, which reads t() on render
  const [menuOpen, setMenuOpen] = useState(false)
  const [view, setView] = useState('notes') // 'notes' | 'configuration' | 'help' | 'releases'
  const [binder, setBinder] = useState(null) // null = binders page, else the opened binder
  const [tab, setTab] = useState('binded') // home tabs: 'binded' | 'unbinded' | 'schedule' | 'activity'
  const [pageEditing, setPageEditing] = useState(null) // an unbound page being edited
  const [editing, setEditing] = useState(null) // null = list, {} = new note, else the opened note

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }, [theme])

  // Same on every page: gray in light, the sunken (darkest) surface in dark.
  useEffect(() => {
    document.body.style.background = theme === 'light' ? 'var(--gr-palette-olive-200)' : 'var(--gr-color-surface-sunken)'
  }, [theme])

  // Close the menu on any click outside it.
  useEffect(() => {
    if (!menuOpen) return
    const close = (e) => !e.target.closest('[data-menu]') && setMenuOpen(false)
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [menuOpen])

  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const nextLang = lang === 'en' ? 'pt-BR' : 'en'

  const next = theme === 'dark' ? 'light' : 'dark'

  return (
    <>
      <nav style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 16px', background: 'var(--gr-color-surface-raised)', width: '100cqw', marginInline: 'calc(50% - 50cqw)', boxSizing: 'border-box', borderBottom: '1px solid var(--gr-color-border-default)' }}>
        <h1 style={{ margin: 0, lineHeight: 0 }}><a href="/" aria-label={t('EShelf home')} onClick={(e) => { e.preventDefault(); setEditing(null); setPageEditing(null); setBinder(null); setView('notes') }}><img src="/logo-just-name.png" alt="EShelf" style={{ display: 'block', height: 40, borderRadius: 4 }} /></a></h1>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', position: 'relative' }} data-menu>
          <Button variant="secondary" aria-label={t('Switch language')} title={t('Switch language')} onClick={() => { setLang(nextLang); setLangState(nextLang) }}>{lang === 'en' ? 'EN' : 'PT'}</Button>
          <Button variant="secondary" aria-label={t('Menu')} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>☰</Button>
          {menuOpen && (
            <div role="menu" style={{ position: 'absolute', top: '100%', right: 0, marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4, padding: 8, background: 'var(--gr-color-surface-raised)', border: '1px solid var(--gr-color-border-default)', borderRadius: 'var(--gr-radius-surface)', zIndex: 10 }}>
              <div style={{ padding: '4px 8px', opacity: 0.7 }} title={user.email}>{user.name || user.email}</div>
              <a href="#" role="menuitem" onClick={(e) => { e.preventDefault(); setMenuOpen(false); setEditing(null); setView('configuration') }} style={{ padding: '4px 8px', color: 'inherit', textDecoration: 'none' }}>{t('Configuration')}</a>
              <a href="#" role="menuitem" onClick={(e) => { e.preventDefault(); setMenuOpen(false); setEditing(null); setView('help') }} style={{ padding: '4px 8px', color: 'inherit', textDecoration: 'none' }}>{t('Help')}</a>
              <a href="#" role="menuitem" onClick={(e) => { e.preventDefault(); setMenuOpen(false); setEditing(null); setView('releases') }} style={{ padding: '4px 8px', color: 'inherit', textDecoration: 'none' }}>{t('Release notes')}</a>
              <a href="#" role="menuitem" onClick={async (e) => { e.preventDefault(); const res = await fetch('/api/auth/logout', { method: 'POST' }); window.location.href = (await res.json()).redirect }} style={{ padding: '4px 8px', color: 'inherit' }} title={user.email}>{t('Sign out')}</a>
            </div>
          )}
        </div>
      </nav>
      <main style={{ padding: '8px 16px 64px' }}>
        {view === 'help' ? (
          <Help />
        ) : view === 'releases' ? (
          <ReleaseNotes />
        ) : view === 'configuration' ? (
          <Button variant="secondary" onClick={() => setTheme(next)}>
            {t(next === 'dark' ? 'Dark' : 'Light')}
          </Button>
        ) : editing ? (
          <NoteEditor key={editing.id} binderId={binder.id} initial={editing} onBack={() => setEditing(null)} />
        ) : pageEditing && !binder ? (
          <PageEditor key={pageEditing.id} initial={pageEditing} onBack={() => setPageEditing(null)} />
        ) : !binder ? (
          <>
            <Tabs value={tab} onValueChange={setTab}>
              <Tabs.List aria-label={t('Home')} style={{ marginBottom: 16 }}>
                <Tabs.Tab value="binded">{t('In binders')}</Tabs.Tab>
                <Tabs.Tab value="unbinded">{t('Unbound')}</Tabs.Tab>
                <Tabs.Tab value="schedule">{t('Schedule')}</Tabs.Tab>
                <Tabs.Tab value="activity">{t('Activity')}</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value="binded">
                <Breadcrumb aria-label="Breadcrumb" style={{ marginBottom: 16 }}>
                  <Breadcrumb.List>
                    <Breadcrumb.Item>
                      <Breadcrumb.Link aria-current="page">{t('Binders')}</Breadcrumb.Link>
                    </Breadcrumb.Item>
                  </Breadcrumb.List>
                </Breadcrumb>
                <BindersList onOpen={setBinder} />
              </Tabs.Panel>
              <Tabs.Panel value="unbinded">
                <Breadcrumb aria-label="Breadcrumb" style={{ marginBottom: 16 }}>
                  <Breadcrumb.List>
                    <Breadcrumb.Item>
                      <Breadcrumb.Link aria-current="page">{t('Unbound pages')}</Breadcrumb.Link>
                    </Breadcrumb.Item>
                  </Breadcrumb.List>
                </Breadcrumb>
                <PagesList onOpen={setPageEditing} />
              </Tabs.Panel>
              <Tabs.Panel value="schedule"><Schedule /></Tabs.Panel>
              <Tabs.Panel value="activity"><Activity /></Tabs.Panel>
            </Tabs>
          </>
        ) : (
          <>
            <Breadcrumb aria-label="Breadcrumb" style={{ marginBottom: 16 }}>
              <Breadcrumb.List>
                <Breadcrumb.Item>
                  <Breadcrumb.Link as="button" type="button" onClick={() => setBinder(null)}>{t('Binders')}</Breadcrumb.Link>
                </Breadcrumb.Item>
                <Breadcrumb.Item>
                  <Breadcrumb.Link aria-current="page">{binder.title}</Breadcrumb.Link>
                </Breadcrumb.Item>
              </Breadcrumb.List>
            </Breadcrumb>
            <div style={{ marginBottom: 32 }}>
              <Button onClick={() => setEditing({})}>{t('Add new subject')}</Button>
            </div>
            <NotesList binderId={binder.id} onOpen={setEditing} />
          </>
        )}
      </main>
      <footer style={{ position: 'fixed', bottom: 0, left: 0, right: 0, background: 'var(--gr-color-surface-raised)', padding: '12px 16px', borderTop: '1px solid var(--gr-color-border-default)' }}>
        <p style={{ margin: 0 }}>{t('Your digital bookshelf.')}</p>
      </footer>
    </>
  )
}

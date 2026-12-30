import { Card } from '@grass-ds/react/card'
import { t, getLang } from './i18n.js'

// Newest first. Add user-facing changes here, with their pt-BR strings in i18n.js.
const RELEASES = [
  ['2026-12-30', [
    'New Current stroke type for links: a ball that runs from one end to the other.',
    'New Animated stroke type: dashes that move along lines, shapes, drawings and links.',
    'Fixed the horizontal scrollbar that showed up on long pages, such as Help.',
    'The manual has a step-by-step guide, with screenshots, on how to organize your notes.',
    'Clearer names: notes are now subjects, their summary is now the contents, and everything inside is a page.',
    'A Release notes page in the ☰ menu lists what changed in EShelf.',
  ]],
  ['2026-12-29', [
    'Export subjects and unbound pages as PDF, JPEG or PNG.',
    'New Line tool, with color, weight and stroke type.',
    'Links can have a color and can stand alone, detached from items.',
    'Press Tab on a text to add a new linked text.',
    'Text boxes now fit their text.',
    'Keyboard shortcuts: 1 for Hand, 2 for Select and 5 for Link.',
    'The Select tool button now shows a mouse arrow.',
    'Fixed link arrow alignment and direction, and texts losing their color when edited.',
  ]],
  ['2026-12-19', [
    'Tag your subjects and filter a binder by tag.',
    'Move an unbound page into a subject from the Unbound list.',
    'Shorter navigation bar with a new logo.',
  ]],
  ['2026-12-18', [
    'Make selected words bold or italic in texts and shapes.',
    'The menu shows who is signed in, and signing out also ends the Garmr session.',
  ]],
  ['2026-12-17', [
    'Press Tab to copy a shape and link it to the copy; double-click a shape to type in it.',
  ]],
  ['2026-12-16', [
    'Sign in with Garmr: each person has their own data.',
    'Font, size and text color tools, and background color for shapes.',
  ]],
  ['2026-12-14', [
    'New Pen tool for editable vector paths.',
    'Undo and redo.',
    'Select several items at once to group them or merge paths.',
    'Text inside shapes.',
  ]],
  ['2026-12-13', [
    'Review schedule with a calendar, and an Activity tab with monthly charts.',
    'New Shape, Image and Rubber tools, sticker types and arrowheads on links.',
    'Interface in English or Portuguese, and a manual in the menu.',
  ]],
  ['2026-12-12', [
    'Binders to organize subjects, and unbound pages.',
    'A canvas with mind map tools, and automatic saving.',
  ]],
  ['2026-12-10', [
    'First version: subjects with colors, drawing pages and light or dark theme.',
  ]],
]

// UTC on both ends, so the day does not shift with the reader's time zone.
const formatDate = (date) => new Date(date).toLocaleDateString(getLang(), { dateStyle: 'long', timeZone: 'UTC' })

export default function ReleaseNotes() {
  return (
    <article style={{ maxWidth: 760, margin: '0 auto', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ margin: 0 }}>{t('Release notes')}</h1>
      {RELEASES.map(([date, changes]) => (
        <Card key={date} variant="outlined">
          <Card.Header><Card.Title><time dateTime={date}>{formatDate(date)}</time></Card.Title></Card.Header>
          <Card.Body><ul style={{ margin: 0 }}>{changes.map((change) => <li key={change}>{t(change)}</li>)}</ul></Card.Body>
        </Card>
      ))}
    </article>
  )
}

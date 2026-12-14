import { t } from './i18n.js'

const S = ({ title, children }) => <section style={{ marginBottom: 24 }}><h2>{t(title)}</h2>{children}</section>

const TOOLS = [
  ['Hand', 'Pan the canvas by dragging. The middle mouse button pans temporarily with any tool.'],
  ['Move', 'Select, drag and resize items (corner handles). Shift+click items, or drag a box over empty canvas, to select several: they move and delete together. Double-click a text or sticker to edit it. Drag a link end to reattach it.'],
  ['Draw', 'Freehand strokes, with adjustable color, weight, stroke type (solid, dashed, dotted, pencil) and smoothness.'],
  ['Pen', 'Click to add corner anchors, click-drag to add a smooth anchor and pull its handles; click the first anchor to close the path, Enter or Esc to finish. Select the path with Move to edit it: drag anchors and handles, double-click an anchor to toggle corner/smooth, double-click the path to add an anchor, Delete on an anchor removes it. Color, weight and stroke type as with Draw.'],
  ['Shape', 'Rectangles, circles and triangles, with color, stroke type and border radius.'],
  ['Text', 'Click or drag to place free text, with color and alignment.'],
  ['Sticker', 'A card whose content is Markdown, a checklist (each row is a checkbox and its text; Enter adds a row) or plain text. Pick the type in the options bar; with the Move tool it changes the selected sticker.'],
  ['Image', 'Click the canvas, then pick a PNG, JPEG, WebP or GIF (up to 10 MB). It is stored on the server and behaves like a sticker.'],
  ['Link', 'Connect two items with a curved line; choose arrowheads at no end, either end or both (mind maps).'],
  ['Merge', 'Enabled when two or more paths are selected with Move: joins them into one path with several subpaths.'],
  ['Group', 'Enabled when two or more items (of any kind) are selected with Move: they then select and move together. Ungroup, enabled when the selection holds a group, undoes it.'],
  ['Eraser', 'Click an item to remove it whole.'],
  ['Rubber', 'Rub over a stroke to erase only the parts under the cursor; pick its size (5, 10, 20 or 40 px).'],
]
const OPTIONS = [
  ['Undo / Redo', 'Step back or forward through the edits made to the current page.'],
  ['Grid', 'Show or hide a background grid.'],
  ['Clear', 'Empty the sheet.'],
  ['Zoom − / +', 'Zoom the canvas out and in.'],
]
const KEYS = [
  ['Esc', 'Cancel the element being created, edited or linked.'],
  ['Ctrl+Z / Ctrl+Y', 'Undo / redo (Ctrl+Shift+Z also redoes).'],
  ['Delete', 'Delete the selected item (Move tool).'],
  ['Double-click', 'Edit a text or sticker (Move tool).'],
  ['Middle mouse + drag', 'Pan the canvas with any tool.'],
  ['Enter', 'Confirm a rename.'],
]

const Rows = ({ rows }) => <dl style={{ margin: 0 }}>{rows.map(([k, v]) => <div key={k} style={{ display: 'flex', gap: 16, padding: '4px 0' }}><dt style={{ flex: '0 0 180px', fontWeight: 600 }}>{t(k)}</dt><dd style={{ margin: 0 }}>{t(v)}</dd></div>)}</dl>

export default function Help() {
  return (
    <article style={{ maxWidth: 760, margin: '0 auto', textAlign: 'left' }}>
      <h1>{t('EShelf manual')}</h1>
      <S title="Purpose"><p>{t('EShelf is your digital bookshelf: binders hold notes, notes hold sheets, and sheets are canvases for drawing, text and mind maps. Standalone pages are unbound canvases you can keep or add to a note later.')}</p></S>
      <S title="How to use">
        <ol>
          <li>{t('On')} <b>{t('Binded')}</b>, {t('create a binder and open it.')}</li>
          <li>{t('Click')} <b>{t('Add new note')}</b>, {t('then add sheets and draw on the canvas with the toolbar.')}</li>
          <li>{t('Use')} <b>{t('Unbinded')}</b> {t('for standalone pages that belong to no binder.')}</li>
          <li>{t('The Schedule tab shows a month calendar of your reviews; press Schedule a review, pick a note or page and give the dates to review it (for example 15/12, 20/12 and 31/12), or apply a recurring schedule (every N days, M times) from a start date. Tick a review when done; each one carries badges for its type (note or page) and its status (Done, Today or Overdue; overdue dates also show in red).')}</li>
          <li>{t('The Activity tab shows a bar chart of how many binders, notes and pages you created in each of the last 12 months.')}</li>
          <li>{t('Click a note or sheet name to rename it. Changes are saved automatically.')}</li>
          <li>{t('Pick the theme (light or dark) under')} <b>{t('Configuration')}</b> {t('in the ☰ menu.')}</li>
        </ol>
      </S>
      <S title="Shortcuts"><Rows rows={KEYS} /></S>
      <S title="Types of tools">
        <ul>
          <li><b>{t('Navigate:')}</b> {t('Hand')}, {t('Move')}</li>
          <li><b>{t('Create:')}</b> {t('Draw')}, {t('Pen')}, {t('Shape')}, {t('Text')}, {t('Sticker')}, {t('Image')}, {t('Link')}</li>
          <li><b>{t('Erase:')}</b> {t('Eraser')}, {t('Rubber')}</li>
          <li><b>{t('Canvas options:')}</b> {t('Undo / Redo')}, {t('Grid')}, {t('Clear')}, {t('Zoom')}</li>
          <li><b>{t('Item options')}</b> {t('(color, weight, stroke type, smoothness, shape, radius, alignment, arrowheads) appear in the toolbar only when the current tool or selection supports them.')}</li>
        </ul>
      </S>
      <S title="Tools available"><Rows rows={[...TOOLS, ...OPTIONS]} /></S>
    </article>
  )
}

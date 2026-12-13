const S = ({ title, children }) => <section style={{ marginBottom: 24 }}><h2>{title}</h2>{children}</section>

const TOOLS = [
  ['Hand', 'Pan the canvas by dragging. The middle mouse button pans temporarily with any tool.'],
  ['Move', 'Select, drag and resize items (corner handles). Double-click a text or sticker to edit it. Drag a link end to reattach it.'],
  ['Draw', 'Freehand strokes, with adjustable color, weight and smoothness.'],
  ['Shape', 'Rectangles, circles and triangles, with color, weight and border radius.'],
  ['Text', 'Click or drag to place free text, with color and alignment.'],
  ['Sticker', 'A card whose content is Markdown.'],
  ['Link', 'Connect two items with a curved line; choose arrowheads at no end, either end or both (mind maps).'],
  ['Eraser', 'Click an item to remove it whole.'],
  ['Rubber', 'Rub over a stroke to erase only the parts under the cursor.'],
]
const OPTIONS = [
  ['Grid', 'Show or hide a background grid.'],
  ['Clear', 'Empty the sheet.'],
  ['Zoom − / +', 'Zoom the canvas out and in.'],
]
const KEYS = [
  ['Esc', 'Cancel the element being created, edited or linked.'],
  ['Delete', 'Delete the selected item (Move tool).'],
  ['Double-click', 'Edit a text or sticker (Move tool).'],
  ['Middle mouse + drag', 'Pan the canvas with any tool.'],
  ['Enter', 'Confirm a rename.'],
]

const Rows = ({ rows }) => <dl style={{ margin: 0 }}>{rows.map(([k, v]) => <div key={k} style={{ display: 'flex', gap: 16, padding: '4px 0' }}><dt style={{ flex: '0 0 180px', fontWeight: 600 }}>{k}</dt><dd style={{ margin: 0 }}>{v}</dd></div>)}</dl>

export default function Help() {
  return (
    <article style={{ maxWidth: 760, margin: '0 auto', textAlign: 'left' }}>
      <h1>EShelf manual</h1>
      <S title="Purpose"><p>EShelf is your digital bookshelf: binders hold notes, notes hold sheets, and sheets are canvases for drawing, text and mind maps. Standalone pages are unbound canvases you can keep or add to a note later.</p></S>
      <S title="How to use">
        <ol>
          <li>On <b>Binded</b>, create a binder and open it.</li>
          <li>Click <b>Add new note</b>, then add sheets and draw on the canvas with the toolbar.</li>
          <li>Use <b>Unbinded</b> for standalone pages that belong to no binder.</li>
          <li>Click a note or sheet name to rename it. Changes are saved automatically.</li>
          <li>Pick the theme (light or dark) under <b>Configuration</b> in the ☰ menu.</li>
        </ol>
      </S>
      <S title="Shortcuts"><Rows rows={KEYS} /></S>
      <S title="Types of tools">
        <ul>
          <li><b>Navigate:</b> Hand, Move</li>
          <li><b>Create:</b> Draw, Shape, Text, Sticker, Link</li>
          <li><b>Erase:</b> Eraser, Rubber</li>
          <li><b>Canvas options:</b> Grid, Clear, Zoom</li>
          <li><b>Item options</b> (color, weight, smoothness, shape, radius, alignment, arrowheads) appear in the toolbar only when the current tool or selection supports them.</li>
        </ul>
      </S>
      <S title="Tools available"><Rows rows={[...TOOLS, ...OPTIONS]} /></S>
    </article>
  )
}

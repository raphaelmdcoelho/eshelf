import { Card } from '@grass-ds/react/card'
import { t } from './i18n.js'
import Guide from './Guide.jsx'

const S = ({ title, children }) => <Card variant="outlined"><Card.Header><Card.Title>{t(title)}</Card.Title></Card.Header><Card.Body>{children}</Card.Body></Card>

const TOOLS = [
  ['Hand', 'Pan the canvas by dragging. The middle mouse button pans temporarily with any tool.'],
  ['Select', 'Select, drag and resize items (corner handles). Shift+click items, or drag a box over empty canvas, to select several: they move and delete together. Double-click a text or sticker to edit it. Drag a link end off its item to unlink it: it stays where you drop it, or joins the item you drop it on. While you drag an end over an item, small squares mark the middle of each side; the end sticks to one when it comes close, and a larger square shows it is aligned. Drag the link itself to take both ends off. A shape you just drew is selected automatically; press Tab to copy the selected shape, without text, next to it (on a free spot, so repeated Tabs make several branches) with an arrow link pointing to the copy; double-click a shape to type text (Tab inside the text saves it and adds another linked shape to type in) (horizontal and vertical alignment are in the options bar). On a text, selected or being typed, Tab opens a new linked text beside it to type in; it is kept once it has text, and Esc drops it.'],
  ['Draw', 'Freehand strokes, with adjustable color, weight, stroke type (solid, dashed, dotted, pencil, animated) and smoothness.'],
  ['Pen', 'Click to add corner anchors, click-drag to add a smooth anchor and pull its handles; click the first anchor to close the path, Enter or Esc to finish. Select the path with the Select tool to edit it: drag anchors and handles, double-click an anchor to toggle corner/smooth, double-click the path to add an anchor, Delete on an anchor removes it. Color, weight and stroke type as with Draw.'],
  ['Line', 'Drag to draw a straight line, with color, weight and stroke type. Afterwards the Select tool takes over with the new line selected: drag either end to adjust it.'],
  ['Shape', 'Drag to draw a rectangle, circle or triangle, with color, stroke type and border radius. Afterwards the Select tool takes over with the new shape selected, ready for Tab to copy it.'],
  ['Text', 'Click to place free text, with color and alignment. The box always fits the text: it follows what you type and the font and size you pick. Drag a corner handle to set the width where lines wrap. Afterwards the Select tool takes over with the new text selected, ready for Tab to add a linked one.'],
  ['Sticker', 'A card whose content is Markdown, a checklist (each row is a checkbox and its text; Enter adds a row) or plain text. Pick the type in the options bar; with the Select tool it changes the selected sticker.'],
  ['Image', 'Click the canvas, then pick a PNG, JPEG, WebP or GIF (up to 10 MB). It is stored on the server and behaves like a sticker.'],
  ['Link', 'Drag from one item to another to connect them with a curved line; an end on empty canvas stays free, so a link can also stand alone. Choose its color, stroke type, and arrowheads at no end, either end or both (mind maps). Arrowheads point up, down, left or right, after the side of the item they touch. When an item moves, the line switches sides so that it does not cross the items it joins.'],
  ['Merge', 'Enabled when two or more paths are selected with the Select tool: joins them into one path with several subpaths.'],
  ['Group', 'Enabled when two or more items (of any kind) are selected with the Select tool: they then select and move together. Ungroup, enabled when the selection holds a group, undoes it.'],
  ['Eraser', 'Click an item to remove it whole.'],
  ['Rubber', 'Rub over a stroke to erase only the parts under the cursor; pick its size (5, 10, 20 or 40 px).'],
]
const SECONDARY = [
  ['Stroke color', 'Default (follows the theme), red, orange, green, blue or purple. Draw, Pen, Line, Shape, Text and Link. With the Select tool it changes the selected item.'],
  ['Stroke weight', '1, 2, 3, 5 or 8 px. Draw, Pen and Line.'],
  ['Stroke type', 'Solid, dashed, dotted, pencil or animated. Draw, Pen, Line, Shape and Link. Animated dashes move the way the line was drawn (on a link, from the item it starts at to the one it ends at). Links also have Current: a ball that runs along the link in that same direction, like electricity on a wire. In exported files animated dashes stand still and the ball is left out; when the system asks for reduced motion, the same happens on screen.'],
  ['Smoothness', 'How much a freehand stroke is smoothed: angular, smooth, softer, very smooth or ultra smooth. Draw only.'],
  ['Shape', 'Rectangle, triangle or circle. Changes the selected shape with the Select tool.'],
  ['Background color', 'Fills the selected shape (select with the Select tool) with none, default, red, orange, green, blue or purple.'],
  ['Text color', 'Color of the text inside the selected shape (select with the Select tool): default, red, orange, green, blue or purple.'],
  ['Border radius', '0, 8, 16 or 32 px corners. Rectangles and triangles.'],
  ['Font and size', 'Pick a font (default, serif, mono, handwriting) and a size (12 to 48) for texts and the text inside shapes (select with the Select tool).'],
  ['Text alignment', 'Left, center, right or justify, plus top, middle or bottom. Texts and the text inside shapes (select with the Select tool).'],
  ['Sticker type', 'Markdown, checklist or text. Sets the type of new stickers, or of the selected one.'],
  ['Arrowheads', 'None, end, start or both. Sets new links, or the selected link.'],
  ['Rubber size', '5, 10, 20 or 40 px. Rubber only.'],
]
const OPTIONS = [
  ['Undo / Redo', 'Step back or forward through the edits made to the current page.'],
  ['Grid', 'Show or hide a background grid.'],
  ['Clear', 'Empty the page.'],
  ['Zoom − / +', 'Zoom the canvas out and in.'],
]
const KEYS = [
  ['Esc', 'Cancel the element being created, edited or linked.'],
  ['1', 'Select the Hand tool.'],
  ['2', 'Select the Select tool.'],
  ['5', 'Select the Link tool.'],
  ['Ctrl+Z / Ctrl+Y', 'Undo / redo (Ctrl+Shift+Z also redoes).'],
  ['Delete', 'Delete the selected item (Select tool).'],
  ['Tab', 'Copy the selected shape, without text, linked to the copy by an arrow (Select tool). On a text, add a new text linked by an arrow and type in it.'],
  ['Ctrl+B / Ctrl+I', 'While typing in a text or shape, make the selected words bold / italic (the B and I buttons above the box do the same; press again to undo).'],
  ['Double-click', 'Edit a text or sticker (Select tool).'],
  ['Middle mouse + drag', 'Pan the canvas with any tool.'],
  ['Enter', 'Confirm a rename.'],
]

const Rows = ({ rows }) => <dl style={{ margin: 0 }}>{rows.map(([k, v], i) => <div key={k} style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', padding: '8px 0', borderTop: i ? '1px solid var(--gr-color-border-default)' : 0 }}><dt style={{ flex: '0 0 180px', fontWeight: 600 }}>{t(k)}</dt><dd style={{ margin: 0, flex: '1 1 160px' }}>{t(v)}</dd></div>)}</dl>

export default function Help() {
  return (
    <article style={{ maxWidth: 760, margin: '0 auto', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ margin: 0 }}>{t('EShelf manual')}</h1>
      <S title="Purpose"><p>{t('EShelf is your digital bookshelf: binders hold subjects, each subject has its pages organized in its contents, and pages are canvases for drawing, text and mind maps. Unbound pages belong to no binder; you can keep them or add them to a subject later.')}</p></S>
      <S title="Organizing your notes"><Guide /></S>
      <S title="How to use">
        <ol>
          <li>{t('On the tab')} <b>{t('In binders')}</b>, {t('create a binder and open it.')}</li>
          <li>{t('Click')} <b>{t('Add new subject')}</b>, {t('then add pages and draw on the canvas with the toolbar.')}</li>
          <li>{t('Use')} <b>{t('Unbound')}</b> {t('for pages that belong to no binder.')}</li>
          <li>{t('In the Unbound list, the arrow button on a page moves it into a subject of any binder (as a new item); the page leaves the list.')}</li>
          <li>{t('The Schedule tab shows a month calendar of your reviews; press Schedule a review, pick a subject or unbound page and give the dates to review it (for example 15/12, 20/12 and 31/12), or apply a recurring schedule (every N days, M times) from a start date. Tick a review when done; each one carries badges for its type (subject or unbound page) and its status (Done, Today or Overdue; overdue dates also show in red).')}</li>
          <li>{t('The Activity tab shows a bar chart of how many binders, subjects and unbound pages you created, and a line chart of how many subjects and unbound pages you reviewed (reviews ticked as done), in each of the last 12 months.')}</li>
          <li>{t('Hover a subject in a binder and press # to give it tags (separated by commas). The tags show under the subject, and the tag buttons above the list filter the subjects.')}</li>
          <li>{t('Click a subject or item name to rename it. Changes are saved automatically. Text you are still typing is saved too when you close the tab. If the last changes may not be saved, the browser asks before closing.')}</li>
          <li>{t('The export button (the arrow into a tray), on a subject\'s contents (every page) or on an unbound page, offers PDF, JPEG and PNG. PDF opens the print dialog, with one sheet of paper per page: choose “Save as PDF” there. JPEG and PNG download one image per page, leaving out empty ones.')}</li>
          <li>{t('The ☰ menu shows the name of the signed-in user at the top.')}</li>
          <li>{t('Release notes, in the ☰ menu, lists what changed in EShelf, newest first.')}</li>
          <li>{t('Pick the theme (light or dark) under')} <b>{t('Configuration')}</b> {t('in the ☰ menu.')}</li>
        </ol>
      </S>
      <S title="Shortcuts"><Rows rows={KEYS} /></S>
      <S title="Types of tools">
        <ul>
          <li><b>{t('Navigate:')}</b> {t('Hand')}, {t('Select')}</li>
          <li><b>{t('Create:')}</b> {t('Draw')}, {t('Pen')}, {t('Line')}, {t('Shape')}, {t('Text')}, {t('Sticker')}, {t('Image')}, {t('Link')}</li>
          <li><b>{t('Erase:')}</b> {t('Eraser')}, {t('Rubber')}</li>
          <li><b>{t('Canvas options:')}</b> {t('Undo / Redo')}, {t('Grid')}, {t('Clear')}, {t('Zoom')}</li>
          <li><b>{t('Item options')}</b> {t('(color, weight, stroke type, smoothness, shape, radius, alignment, arrowheads) appear in the toolbar only when the current tool or selection supports them.')}</li>
        </ul>
      </S>
      <S title="Tools available"><Rows rows={[...TOOLS, ...OPTIONS]} /></S>
      <S title="Secondary tools">
        <p style={{ marginTop: 0 }}>{t('Each one opens an options bar from the toolbar, and appears only when the current tool or the selection (Select) supports it. With the Select tool, changes apply to the selected item.')}</p>
        <Rows rows={SECONDARY} />
      </S>
    </article>
  )
}

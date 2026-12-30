import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@grass-ds/react/button'
import { Toolbar } from '@grass-ds/react/toolbar'
import { Breadcrumb } from '@grass-ds/react/breadcrumb'
import { Pagination } from '@grass-ds/react/pagination'
import { TextField } from '@grass-ds/react/text-field'
import { Markdown, inline } from './Markdown.jsx'
import { t as tr } from './i18n.js'
import { middles, snap, drawLink, freeAt, freeEnd, isFree, itemOf, joinEnd, letGo, routeOf, shiftFree } from './links.js'
import { fitText } from './fit.js'
import ExportMenu from './ExportMenu.jsx'

const newPage = () => ({ strokes: [], texts: [], links: [], shapes: [], stickers: [], paths: [] })
const ARROWS = { none: 'None', end: 'End', start: 'Start', both: 'Both' }
const SHAPES = { rectangle: 'Rectangle', triangle: 'Triangle', circle: 'Circle' }
// Ids of what moves with an item: itself, and for a link everything at its joined ends, links included.
const ends = (page, id) => { const l = page.links.find((k) => k.id === id); return l ? [id, ...[l.from, l.to].filter(Boolean).flatMap((i) => ends(page, i))] : [id] }
// Ids of links that end on a removed id, or on a link removed with it.
const dangling = (links, gone) => {
  const ids = new Set(gone)
  for (let n = -1; n !== ids.size;) { n = ids.size; links.forEach((l) => (ids.has(l.from) || ids.has(l.to)) && ids.add(l.id)) }
  return ids
}
// Page with the item being dragged shifted by d. A link dragged by itself (at: how it was drawn) comes off the items it joined.
const moved = (page, { kind, key, ids: all, at: drawn, d: [dx, dy] }) => {
  if (drawn) return dx || dy ? { ...page, links: page.links.map((l, i) => (i === key ? letGo(l, drawn, [dx, dy]) : l)) } : page
  const ids = all ?? ends(page, page[`${kind}s`][key].id)
  const shift = ([x, y]) => [x + dx, y + dy]
  const at = (it) => (ids.includes(it.id) ? { ...it, x: it.x + dx, y: it.y + dy } : it)
  return {
    ...page,
    strokes: page.strokes.map((st) => (ids.includes(st.id) ? { ...st, pts: st.pts.map(shift) } : st)),
    texts: page.texts.map(at),
    shapes: page.shapes.map(at),
    paths: page.paths.map((pa) => (ids.includes(pa.id) ? { ...pa, pts: pa.pts.map((q) => ({ ...q, p: shift(q.p) })) } : pa)),
    stickers: page.stickers.map(at),
    links: page.links.map((l) => (ids.includes(l.id) ? shiftFree(l, [dx, dy]) : l)),
  }
}
// foreignObject props that lay HTML out at on-screen size (zoom via CSS) and undo the parent's scale, so text is rasterized crisp instead of upscaled.
const crisp = (t, zoom) => ({ width: t.w * zoom, height: t.h * zoom, transform: `translate(${t.x} ${t.y}) scale(${1 / zoom})` })

// Page with an item stretched from bounds b to bounds n (strokes are scaled point by point).
const resized = (page, { kind, key, b, n }) => {
  const list = `${kind}s`, sx = n.w / (b.w || 1), sy = n.h / (b.h || 1)
  return { ...page, [list]: page[list].map((it, i) => i !== key ? it : kind === 'stroke' ? { ...it, pts: it.pts.map(([x, y]) => [n.x + (x - b.x) * sx, n.y + (y - b.y) * sy]) } : kind === 'path' ? { ...it, pts: it.pts.map((q) => ({ ...q, p: [n.x + (q.p[0] - b.x) * sx, n.y + (q.p[1] - b.y) * sy], ...(q.h && { h: [q.h[0] * sx, q.h[1] * sy] }) })) } : { ...it, ...n, ...(kind === 'text' && n !== b && { wrap: n.w }) }) }
}
// Every page is read through this: gives all items an id (links refer to them), turns legacy strokes (bare point lists), legacy
// baseline texts and legacy mind-map nodes into the current shapes. Returns the same object when nothing needed fixing.
const norm = (page) => {
  const old = page.nodes?.length || !page.shapes || !page.links || page.links.some((l) => !l.id) || !page.stickers || !page.paths || (page.strokes ?? []).some((st) => !st.id || Array.isArray(st)) || page.texts.some((t) => !t.id || !t.w) || page.shapes.some((sh) => !sh.id) || page.paths?.some((pa) => !pa.id) || page.stickers.some((st) => !st.id)
  if (!old) return page
  const texts = page.texts.map((t) => (t.w ? { ...t, id: t.id ?? uid() } : { id: t.id ?? uid(), text: t.text, x: t.x, y: t.y - 24, w: Math.max(80, t.text.length * 14), h: 32 }))
  // a node was a box centred on x,y; it becomes a text box of the same size
  const nodes = (page.nodes ?? []).map((n) => { const w = Math.max(80, n.text.length * 12 + 32); return { id: n.id, text: n.text, x: n.x - w / 2, y: n.y - 22, w, h: 44 } })
  const strokes = page.strokes.map((st) => ({ ...(Array.isArray(st) ? { pts: st } : st), id: st.id ?? uid() }))
  const { nodes: _gone, ...rest } = page
  return { ...rest, strokes, texts: [...texts, ...nodes], shapes: (page.shapes ?? []).map((sh) => ({ ...sh, id: sh.id ?? uid() })), links: (page.links ?? []).map((l) => ({ ...l, id: l.id ?? uid() })), stickers: (page.stickers ?? []).map((st) => ({ ...st, id: st.id ?? uid() })), paths: (page.paths ?? []).map((pa) => ({ ...pa, id: pa.id ?? uid() })) }
}
// Page with the parts of strokes within RUB of point p cut away; a stroke is split in two when cut in the middle.
const RUBS = [5, 10, 20, 40] // rubber radii
const rub = (page, [px, py], links, RUB) => {
  const gone = []
  const strokes = page.strokes.flatMap((st) => {
    const dense = st.pts.flatMap((a, i, ps) => { // densified so a cut is clean even on long segments
      const b = ps[i + 1], n = b ? Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2) : 1
      return Array.from({ length: n }, (_, k) => b ? [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n] : a)
    })
    const r = RUB + (st.w ?? 3) / 2, hit = ([x, y]) => Math.hypot(x - px, y - py) <= r
    if (!dense.some(hit)) return [st]
    const runs = dense.reduce((acc, q) => (hit(q) ? acc.push([]) : acc.at(-1).push(q), acc), [[]]).filter((run) => run.length > 1)
    if (!runs.length) gone.push(st.id)
    return runs.map((pts, i) => ({ ...st, id: i ? uid() : st.id, pts }))
  })
  return { ...page, strokes, links: page.links.filter((l) => !dangling(links, gone).has(l.id)) }
}
// Bounding box of an item.
const bounds = (it, kind) => {
  if (kind !== 'stroke' && kind !== 'path') return { x: it.x, y: it.y, w: it.w, h: it.h }
  const ps = kind === 'path' ? it.pts.map((q) => q.p) : it.pts // shortcut: a path's box is its anchors', not its curve's; fine until curves bulge far past them
  const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1])
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
}
// Normalised bounding box of a shape dragged from one corner to the opposite one.
const DASHES = { solid: 'Solid', dashed: 'Dashed', dotted: 'Dotted', pencil: 'Pencil', animated: 'Animated', current: 'Current' } // current is for links only
const fx = (d) => (d === 'pencil' ? 'url(#pencil)' : undefined)
const dashArray = (d, w) => (d === 'dashed' || d === 'animated' ? `${3 * w} ${2 * w}` : d === 'dotted' ? `0 ${2 * w}` : undefined) // dots are zero-length dashes with round caps
// Animated: dashes that march the way the line was drawn (see .flow in index.css). The speed is the same at every weight.
const flow = (d, w) => (d === 'animated' ? { className: 'flow', style: { '--period': 5 * w, animationDuration: `${w / 5}s` } } : {})
// Current: a ball running along a link from its start to its end, at the same speed on every length.
function Current({ d }) {
  const path = useRef(null)
  const [length, setLength] = useState(0)
  useLayoutEffect(() => setLength(path.current.getTotalLength()), [d])
  return (
    <>
      <path ref={path} d={d} fill="none" />
      {length > 0 && (
        <circle className="current" r="5" fill="currentColor">
          <animateMotion path={d} dur={`${length / 120}s`} repeatCount="indefinite" />
        </circle>
      )}
    </>
  )
}
const box = ({ from: [x1, y1], to: [x2, y2] }, kind, color, r, dash) => ({ kind, color, r, dash, x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) })
// Closed polygon path with every corner rounded by r (capped at half the shortest edge).
const rounded = (v, r = 0) => {
  const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])
  const k = Math.min(r, ...v.map((a, i) => len(a, v[(i + 1) % v.length]) / 2))
  const toward = (a, b) => [a[0] + ((b[0] - a[0]) * k) / len(a, b), a[1] + ((b[1] - a[1]) * k) / len(a, b)]
  return v.map((a, i) => { const p = toward(a, v[(i + v.length - 1) % v.length]), q = toward(a, v[(i + 1) % v.length]); return `${i ? 'L' : 'M'}${p} Q${a} ${q}` }).join('') + 'Z'
}
const ShapeMark = ({ s, hit }) => {
  const p = { fill: hit ? 'transparent' : s.fill ?? 'none', fillOpacity: hit ? undefined : 0.3, stroke: hit ? 'transparent' : s.color ?? 'currentColor', strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round', strokeDasharray: dashArray(s.dash, 3), filter: hit ? undefined : fx(s.dash), ...(!hit && flow(s.dash, 3)) }
  if (s.kind === 'circle') return <ellipse cx={s.x + s.w / 2} cy={s.y + s.h / 2} rx={s.w / 2} ry={s.h / 2} {...p} />
  if (s.kind === 'triangle') return <path d={rounded([[s.x + s.w / 2, s.y], [s.x + s.w, s.y + s.h], [s.x, s.y + s.h]], s.r)} {...p} />
  return <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={Math.min(s.r ?? 0, s.w / 2, s.h / 2)} {...p} />
}
// Page with the paths ps merged into the first one (see subs).
const join = (page, ps) => ({ ...page, paths: page.paths.filter((pa) => !ps.slice(1).includes(pa)).map((pa) => (pa === ps[0] ? { ...pa, pts: [...pa.pts, ...ps.slice(1).flatMap((b) => b.pts.map((q, k) => (k ? q : { ...q, m: true, c: b.closed })))] } : pa)) })
const uid = () => Math.random().toString(36).slice(2)
// Copy of a shape or text for Tab: no text, placed to its right at the first row (same row, then below, above, ...) that none of `others` occupies.
const branch = (others, sh) => {
  const { text, ...rest } = sh, hit = (y) => others.some((o) => o.x < sh.x + sh.w * 2 + 60 && o.x + o.w > sh.x + sh.w + 60 && o.y < y + sh.h && o.y + o.h > y)
  let k = 0, y = sh.y
  while (hit(y)) { k++; y = sh.y + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (sh.h + 30) }
  return { ...rest, id: uid(), x: sh.x + sh.w + 60, y }
}
// Vector path: anchors { p: [x, y], h?: [dx, dy] }; h is the out handle and its mirror the in handle (no h = corner).
const ctl = (a, b) => [a.p, a.h ? [a.p[0] + a.h[0], a.p[1] + a.h[1]] : a.p, b.h ? [b.p[0] - b.h[0], b.p[1] - b.h[1]] : b.p, b.p]
// A straight line is a path of two corner anchors, so it is styled, linked and edited like any path.
const segment = ({ from, to }) => ({ pts: [{ p: from }, { p: to }], closed: false })
const isLine = (pa) => pa.pts.length === 2 && !pa.pts.some((q) => q.h)
// A merged path holds several subpaths: an anchor with m: true starts a new one, and its c says whether that subpath is closed.
const subs = ({ pts, closed }) => pts.reduce((o, q, i) => (!i || q.m ? o.push({ at: i, pts: [q], closed: i ? q.c : closed }) : o.at(-1).pts.push(q), o), [])
const segs = (path) => subs(path).flatMap(({ at, pts, closed }) => pts.map((a, k) => [a, pts[k + 1] ?? (closed ? pts[0] : null), at + k + 1]).filter(([, b]) => b)) // [from, to, index a new anchor between them takes]
const pathD = (path) => subs(path).map((sp) => `M${sp.pts[0].p}` + segs({ pts: sp.pts, closed: sp.closed }).map(([a, b]) => `C${ctl(a, b).slice(1)}`).join('') + (sp.closed ? 'Z' : '')).join('')
const bez = ([a, b, c, d], t) => [0, 1].map((k) => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * d[k])
// Where to insert a new anchor so it lands on the path nearest to q: { i: index it takes, p }.
const nearest = (path, q) => {
  let best = { d: Infinity }
  segs(path).forEach(([a, b, j]) => { for (let n = 0; n <= 20; n++) { const p = bez(ctl(a, b), n / 20), d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best.d) best = { d, i: j, p: p.map(Math.round) } } })
  return best
}

// Smoothness levels: every point is kept; each pass is a Taubin smooth (shrink step, then an equal-and-opposite inflate step)
// that averages neighbours without shrinking the path. Endpoints stay fixed.
const SMOOTHNESS = {
  angular: { label: 'Angular', passes: 0 },
  smooth: { label: 'Smooth', passes: 2 },
  softer: { label: 'Softer', passes: 4 },
  silky: { label: 'Very smooth', passes: 8 },
  glass: { label: 'Ultra smooth', passes: 16 },
}
// 'currentColor' follows the theme; the rest are fixed.
const COLORS = { currentColor: 'Default', '#e03131': 'Red', '#f08c00': 'Orange', '#2f9e44': 'Green', '#1971c2': 'Blue', '#9c36b5': 'Purple' }
const LAMBDA = 0.5
const MU = -0.53 // slightly stronger than LAMBDA so the inflate step cancels the shrink
const step = (pts, f) => pts.map((p, i) => (i === 0 || i === pts.length - 1 ? p : [0, 1].map((k) => p[k] + f * ((pts[i - 1][k] + pts[i + 1][k]) / 2 - p[k]))))
const shape = (stroke, { passes }) => {
  let pts = stroke
  if (stroke.length > 2) for (let n = 0; n < passes; n++) pts = step(step(pts, LAMBDA), MU)
  return pts
}

// One canvas page filling the viewport between nav and footer (nav 105px, footer 49px); 1 SVG unit = 1px.
export function Page({ page: raw, onTool, onSelect, stickerType, smooth, weight, dash: picked, rubSize, radius, shapeKind, arrowKind, color, tool, grid, zoom = 1, onChange, print }) {
  const page = useMemo(() => norm(raw), [raw])
  const dash = picked === 'current' && tool !== 'link' ? 'solid' : picked
  // print: a still copy for PDF export, framed on what is drawn instead of filling the viewport
  const world = useRef(null)
  const [frame, setFrame] = useState(null)
  useLayoutEffect(() => {
    if (!print) return
    const { x, y, width, height } = world.current.getBBox(), m = 8 // room for stroke widths, which the box leaves out
    setFrame({ x: x - m, y: y - m, w: width + 2 * m, h: height + 2 * m })
  }, [print, page])
  const canvas = useRef(null) // the element texts are measured in
  const fit = (t, patch) => fitText(canvas.current, t, patch, () => textNodes({ ...t, ...patch }.text), (f) => FONTS[f])
  // The text being typed, with `live`: its box fitted to the raw text (markers included) as the textarea shows it.
  const typing = (p, value) => {
    const f = fitText(canvas.current, p, {}, () => [value + (!value || value.endsWith('\n') ? '\u200b' : '')], (f) => FONTS[f], zoom)
    return { ...p, wrap: f.wrap, live: { x: p.from ? p.x : f.x, y: f.y, w: f.w, h: f.h } } // a branch only grows away from the text it comes from
  }
  const [live, setLive] = useState(null) // stroke being drawn
  const [pending, setPending] = useState(null) // text being typed; `from`: id of the text it branches off (Tab), linked to it once saved
  const [pan, setPan] = useState([0, 0]) // view offset; strokes/texts are stored in world coords, so the canvas is unbounded
  const [grab, setGrab] = useState(null) // hand drag: pointer + pan at press
  const [drag, setDrag] = useState(null) // move tool: { kind: 'link'|'stroke'|'text'|'shape', key, from: [x, y], d: [dx, dy] }
  const [liveShape, setLiveShape] = useState(null) // shape tool: { from, to } while dragging
  const [liveLine, setLiveLine] = useState(null) // line tool: { from, to } while dragging
  const [linking, setLinking] = useState(null) // link tool: { from: item id, or fp: [x, y] when started on empty canvas, tp: [x, y] }
  const [selected, setSelected] = useState(null) // move tool: id of the clicked item
  const [group, setGroup] = useState([]) // move tool: ids of two or more selected items (then `selected` is null)
  const [marquee, setMarquee] = useState(null) // move tool: marquee { from, to } dragged over empty canvas
  const [hover, setHover] = useState(null) // move tool: id of the item under the pointer
  const selectNext = useRef(null) // id to select once the tool switches to move (a freshly drawn shape)
  useEffect(() => { setSelected(selectNext.current); selectNext.current = null; setGroup([]); setHover(null); setPtSel(null); if (tool !== 'pen') finish() }, [tool])
  const [rs, setRs] = useState(null) // move tool: resizing the selected item: { kind, key, b: bounds at press, n: new bounds, c: [cx, cy] corner }
  const [cut, setCut] = useState(null) // rubber tool: the page with the parts rubbed so far
  const [draft, setDraft] = useState(null) // pen tool: path being built { pts, closed }
  const [penDrag, setPenDrag] = useState(false) // pen tool: pulling the handles of the last anchor
  const [pe, setPe] = useState(null) // move tool: dragging an anchor/handle of the selected path: { k: path index, i: anchor, mode: 'p'|'h', s: handle side, pts, moved }
  const [ptSel, setPtSel] = useState(null) // move tool: selected anchor of the selected path
  const [anc, setAnc] = useState(null) // move tool: dragging a link end: { i: link index, end: 'fa'|'ta', l: the link as it would be dropped, null until it moves }
  const shown0 = cut ?? (pe ? { ...page, paths: page.paths.map((pa, n) => (n === pe.k ? { ...pa, pts: pe.pts } : pa)) } : rs ? resized(page, rs) : drag ? moved(page, drag) : page)
  const shown = anc?.l ? { ...shown0, links: shown0.links.map((l, i) => (i === anc.i ? anc.l : l)) } : shown0
  const links = page.links
  // Everything a link can join: [{ id, kind, bounds }], in drawing order.
  const items = [['stroke', 'strokes'], ['text', 'texts'], ['shape', 'shapes'], ['sticker', 'stickers'], ['path', 'paths']].flatMap(([kind, list]) => shown[list].map((it, i) => ({ id: it.id, kind, i, b: bounds(it, kind) })))
  shown.links.forEach((l, i) => { // a link is itself linkable, at the middle of its line (only earlier links can be its ends)
    const r = linkRoute(l)
    if (!r) return
    const [x, y] = drawLink(r, l.arrow).mid
    items.push({ id: l.id, kind: 'link', i, b: { x: x - 6, y: y - 6, w: 12, h: 12 } })
  })
  const gs = page.groups ?? [] // [{ id, ids }]: items that select and move together
  const expand = (ids) => { const out = new Set(ids); gs.forEach((g) => g.ids.some((i) => out.has(i)) && g.ids.forEach((i) => byId(i) && out.add(i))); return [...out] }
  const pick = (ids, toggle) => { // the selection becomes ids, with toggle added or removed
    const mates = toggle && expand([toggle]) // a group is picked, or dropped, whole
    const next = expand(toggle ? (ids.includes(toggle) ? ids.filter((x) => !mates.includes(x)) : [...ids, ...mates]) : ids)
    setGroup(next.length > 1 ? next : []); setSelected(next.length === 1 ? next[0] : null)
  }
  function byId(id) { return items.find((it) => it.id === id) }
  function linkRoute(l) { return routeOf(l, (id) => byId(id)?.b) }
  const itemAt = (e, but) => { // the link-able item under a pointer event, top-most first; `but` is a link to look through
    const els = document.elementsFromPoint(e.clientX, e.clientY).map((el) => el.closest?.('[data-move]')?.dataset.move.split(':')).filter(Boolean)
    return els.map(([k, i]) => shown[`${k}s`][i]?.id).find((id) => id !== but)
  }
  const joined = (a, b, but) => links.some((l) => l.id !== but && ((l.from === a && l.to === b) || (l.from === b && l.to === a)))
  // Link i with an end taken to p: joined to the item there, still on its own item while close to it, else free.
  const dropEnd = (i, end, p, id) => {
    const l = links[i], other = itemOf(l, end === 'fa' ? 'ta' : 'fa'), own = itemOf(l, end), it = byId(id), b = byId(own)?.b, near = 12 / zoom
    const anchor = (t) => snap(t.b, p, t.kind === 'link' ? 0 : 6 / zoom) // a link's box is just a spot: nothing to align to
    // a link can only end on links before it (see items), and not twice on one item or on a pair already linked
    if (it && id !== other && (it.kind !== 'link' || it.i < i) && !(other && joined(id, other, l.id))) return joinEnd(l, end, id, anchor(it))
    if (b && p[0] >= b.x - near && p[0] <= b.x + b.w + near && p[1] >= b.y - near && p[1] <= b.y + b.h + near) return joinEnd(l, end, own, anchor(byId(own)))
    return freeEnd(l, end, p)
  }

  const finish = (closed = false) => {
    if (draft?.pts.length > 1) onChange({ ...page, paths: [...page.paths, { id: uid(), pts: draft.pts, closed, color, w: weight, dash }] })
    setDraft(null)
  }
  const point = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    return [Math.round((e.clientX - r.left - pan[0]) / zoom), Math.round((e.clientY - r.top - pan[1]) / zoom)]
  }
  const down = (e) => {
    if (tool === 'hand' || e.button === 1) { // the middle button pans temporarily, whatever the tool
      e.preventDefault() // no browser autoscroll
      e.currentTarget.setPointerCapture(e.pointerId)
      return setGrab([e.clientX, e.clientY, ...pan])
    }
    if (tool === 'move') {
      const end = e.target.dataset?.anchor
      if (end) { // an end handle of the selected link
        e.currentTarget.setPointerCapture(e.pointerId)
        return setAnc({ i: byId(selected).i, end, l: null })
      }
      const { pt, hd } = e.target.dataset ?? {}
      if (pt != null || hd != null) { // an anchor or handle of the selected path
        const [i, s] = (pt ?? hd).split(',').map(Number), k = byId(selected).i
        e.currentTarget.setPointerCapture(e.pointerId)
        setPtSel(i)
        return setPe({ k, i, mode: pt != null ? 'p' : 'h', s, pts: page.paths[k].pts })
      }
      setPtSel(null)
      const c = e.target.dataset?.corner
      if (c) { // a resize handle of the selected item
        const it = byId(selected)
        e.currentTarget.setPointerCapture(e.pointerId)
        return setRs({ kind: it.kind, key: it.i, b: it.b, n: it.b, c: c.split(',').map(Number) })
      }
      const [kind, key] = e.target.closest('[data-move]')?.dataset.move.split(':') ?? []
      const id = kind && shown[`${kind}s`][key]?.id
      e.currentTarget.setPointerCapture(e.pointerId)
      if (e.shiftKey && id) return pick(group.length ? group : selected ? [selected] : [], id)
      if (!kind) { pick([]); return setMarquee({ from: point(e), to: point(e) }) } // empty canvas: clear, and start a marquee
      const many = group.includes(id) // dragging a member moves the whole group
      if (!many) pick([id])
      return setDrag({ kind, key: Number(key), from: point(e), d: [0, 0], ...(many ? { ids: group.flatMap((g) => ends(page, g)) } : kind === 'link' && { at: linkRoute(links[key]) }) })
    }
    if (tool === 'link') {
      const from = itemAt(e)
      e.currentTarget.setPointerCapture(e.pointerId)
      return setLinking({ ...(from ? { from } : { fp: point(e) }), start: point(e), tp: point(e) })
    }
    if (tool === 'pen') {
      const p = point(e), first = draft?.pts[0]
      e.currentTarget.setPointerCapture(e.pointerId)
      if (draft?.pts.length > 2 && Math.hypot(p[0] - first.p[0], p[1] - first.p[1]) < 10 / zoom) return finish(true) // back on the first anchor closes the path
      setDraft({ pts: [...(draft?.pts ?? []), { p }] })
      return setPenDrag(true)
    }
    if (tool === 'shape') {
      e.currentTarget.setPointerCapture(e.pointerId)
      const p = point(e)
      return setLiveShape({ from: p, to: p })
    }
    if (tool === 'line') {
      e.currentTarget.setPointerCapture(e.pointerId)
      const p = point(e)
      return setLiveLine({ from: p, to: p })
    }
    if (tool === 'rub') {
      e.currentTarget.setPointerCapture(e.pointerId)
      return setCut(rub(page, point(e), links, rubSize))
    }
    if (tool !== 'draw') return
    e.currentTarget.setPointerCapture(e.pointerId)
    setLive([point(e)])
  }
  const move = (e) => {
    if (pe) {
      const [px, py] = point(e)
      return setPe({ ...pe, moved: true, pts: pe.pts.map((q, n) => (n !== pe.i ? q : pe.mode === 'p' ? { ...q, p: [px, py] } : { ...q, h: [(px - q.p[0]) * pe.s, (py - q.p[1]) * pe.s] })) })
    }
    if (penDrag) {
      const [px, py] = point(e), { p } = draft.pts.at(-1), h = [px - p[0], py - p[1]]
      return setDraft({ pts: draft.pts.map((q, n) => (n === draft.pts.length - 1 ? { p, ...(Math.hypot(...h) > 4 && { h }) } : q)) })
    }
    if (rs) {
      const { b, c: [cx, cy] } = rs, [px, py] = point(e)
      const fx = b.x + (1 - cx) * b.w, fy = b.y + (1 - cy) * b.h // the corner opposite the handle stays put
      const w = Math.max(8, cx ? px - fx : fx - px), h = Math.max(8, cy ? py - fy : fy - py) // no flipping past the fixed corner
      return setRs({ ...rs, n: { x: cx ? fx : fx - w, y: cy ? fy : fy - h, w, h } })
    }
    if (anc) return setAnc({ ...anc, l: dropEnd(anc.i, anc.end, point(e), itemAt(e, links[anc.i].id)) })
    if (tool === 'move' && !drag) { const [k, i] = e.target.closest('[data-move]')?.dataset.move.split(':') ?? []; setHover(k ? shown[`${k}s`][i]?.id : null) }
    if (marquee) return setMarquee({ ...marquee, to: point(e) })
    if (drag) {
      const p = point(e), d = [p[0] - drag.from[0], p[1] - drag.from[1]]
      if (drag.at && !drag.off && Math.hypot(...d) < 6 / zoom) return // a shaky click does not pull a link off its items
      return setDrag({ ...drag, off: true, d })
    }
    if (cut) return setCut(rub(cut, point(e), links, rubSize))
    if (linking) return setLinking({ ...linking, tp: point(e) })
    if (liveShape) return setLiveShape({ ...liveShape, to: point(e) })
    if (liveLine) return setLiveLine({ ...liveLine, to: point(e) })
    if (grab) return setPan([grab[2] + e.clientX - grab[0], grab[3] + e.clientY - grab[1]])
    live && setLive([...live, point(e)])
  }
  const up = (e) => {
    setGrab(null)
    setPenDrag(false)
    if (marquee) {
      const [x0, x1] = [marquee.from[0], marquee.to[0]].sort((a, b) => a - b), [y0, y1] = [marquee.from[1], marquee.to[1]].sort((a, b) => a - b)
      const ids = items.filter(({ kind, b }) => kind !== 'link' && b.x <= x1 && b.x + b.w >= x0 && b.y <= y1 && b.y + b.h >= y0).map((it) => it.id)
      // a link follows the items it joins, so only one with a free end is picked, when all of it is in the box
      const inBox = (l) => ['fa', 'ta'].every((end) => { const p = freeAt(l, end); return p ? p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1 : ids.includes(itemOf(l, end)) })
      pick([...ids, ...links.filter((l) => isFree(l) && inBox(l)).map((l) => l.id)])
      setMarquee(null)
    }
    if (pe) { if (pe.moved) onChange(shown); setPe(null) }
    if (cut) { onChange(cut); setCut(null) }
    if (rs) {
      if (rs.n !== rs.b) onChange(rs.kind === 'text' ? { ...shown, texts: shown.texts.map((t, i) => (i === rs.key ? fit(t) : t)) } : shown)
      setRs(null)
    }
    if (anc) { if (anc.l) onChange(shown); setAnc(null) }
    if (drag) {
      if (drag.d[0] || drag.d[1]) onChange(shown)
      setDrag(null)
    }
    if (linking) {
      const to = itemAt(e), { from, fp, start } = linking, tp = point(e)
      if (to && to === from) { // a plain click on a link sets its arrowhead
        if (links.some((l) => l.id === to)) onChange({ ...page, links: links.map((l) => l.id === to ? { ...l, arrow: arrowKind } : l) })
      } else if (from && to ? !joined(from, to) : Math.hypot(tp[0] - start[0], tp[1] - start[1]) >= 8) { // an end on empty canvas is free; ignore a plain click there
        onChange({ ...page, links: [...links, { id: uid(), ...(from ? { from } : { fp }), ...(to ? { to } : { tp }), arrow: arrowKind, color, dash }] })
      }
      setLinking(null)
    }
    if (liveShape) {
      const sh = { id: uid(), ...box(liveShape, shapeKind, color, radius, dash) }
      if (sh.w >= 8 && sh.h >= 8) { onChange({ ...page, shapes: [...page.shapes, sh] }); selectNext.current = sh.id; onTool('move') } // ignore a plain click
      setLiveShape(null)
    }
    if (liveLine) {
      const { from, to } = liveLine
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) >= 8) { // ignore a plain click
        const pa = { id: uid(), ...segment(liveLine), color, w: weight, dash }
        onChange({ ...page, paths: [...page.paths, pa] }); selectNext.current = pa.id; onTool('move')
      }
      setLiveLine(null)
    }
    if (live) onChange({ ...page, strokes: [...page.strokes, { id: uid(), pts: shape(live, SMOOTHNESS[smooth]), color, w: weight, dash }] })
    setLive(null)
  }
  // Placed on click, not pointerdown: the press would otherwise steal focus from the new input and close it.
  const click = (e) => {
    if (tool === 'image') { // pick a file, upload it, drop it where the canvas was clicked
      const [x, y] = point(e), input = document.createElement('input')
      input.type = 'file'
      input.accept = 'image/png,image/jpeg,image/webp,image/gif'
      input.onchange = async () => {
        const file = input.files[0]
        try {
          const res = await fetch('/api/images', { method: 'POST', headers: { 'Content-Type': file.type }, body: file })
          if (!res.ok) throw new Error()
          const { src } = await res.json()
          const im = new Image()
          im.onload = () => { // shortcut: onChange uses the page as it was at the click, so edits made during the upload are lost
            const k = Math.min(1, 300 / im.width)
            onChange({ ...page, stickers: [...page.stickers, { id: uid(), x, y, w: Math.round(im.width * k), h: Math.round(im.height * k), src }] })
            onTool('move')
          }
          im.src = src
        } catch { window.alert(tr('Could not upload the image.')) }
      }
      return input.click()
    }
    if (tool === 'text' || tool === 'sticker') {
      if (pending) return
      const list = `${tool}s`
      let i = e.target.closest(`[data-move^="${tool}:"]`)?.dataset.move.split(':')[1] // clicking a committed one re-opens it
      if (page[list][i]?.src) i = undefined // an image has no markdown to edit
      if (tool === 'text') return setPending(i == null ? typing({ list, x: point(e)[0], y: point(e)[1], w: 0, h: 0, align: 'left', wrap: 0 }, '') : reopen(Number(i)))
      const size = { w: 200, h: 140 }
      return setPending(i == null ? { list, x: point(e)[0], y: point(e)[1], ...size, type: stickerType } : { list, ...size, ...page[list][i], idx: Number(i) })
    }
  }
  const reopen = (i) => { // the wrap width of an old text comes from its text as shown, so it is settled before measuring the raw one
    const t = page.texts[i]
    return typing({ list: 'texts', ...t, wrap: fit(t).wrap, idx: i }, t.text)
  }
  // Tab on text t of page pg: type in a new text of the same style beside it. An empty text is never saved, so the link waits for the text too.
  const branchText = (pg, t) => {
    setSelected(t.id)
    setPending(typing({ list: 'texts', ...branch([...pg.texts, ...pg.shapes], t), text: '', w: 0, align: t.align ?? 'left', wrap: fit(t).wrap, from: t.id }, ''))
  }
  // Move tool: double-clicking a text or sticker re-opens it for editing.
  const sel2 = () => page.paths.find((pa) => pa.id === selected)
  const edit = (e) => {
    if (tool !== 'move' || pending) return
    // elementsFromPoint, not e.target: the pointer capture from the move tool retargets the click to the svg
    const sp = byId(selected)?.kind === 'path' && sel2()
    if (sp) {
      const els = document.elementsFromPoint(e.clientX, e.clientY), a = els.find((el) => el.dataset?.pt != null)?.dataset.pt
      if (a != null) { // an anchor: toggle corner <-> smooth
        const i = Number(a.split(',')[0]), pts = sp.pts, [pr, nx] = [pts[i - 1] ?? pts[i], pts[i + 1] ?? pts[i]]
        const h = pts[i].h ? undefined : [(nx.p[0] - pr.p[0]) / 4 || 20, (nx.p[1] - pr.p[1]) / 4]
        return onChange({ ...page, paths: page.paths.map((pa) => (pa.id === selected ? { ...pa, pts: pts.map((q, n) => (n !== i ? q : { ...q, h })) } : pa)) })
      }
      if (els.some((el) => el.closest?.('[data-move]')?.dataset.move === `path:${byId(selected).i}`)) { // the path itself: add an anchor there
        const { i, p } = nearest(sp, point(e))
        return onChange({ ...page, paths: page.paths.map((pa) => (pa.id === selected ? { ...pa, pts: [...pa.pts.slice(0, i), { p }, ...pa.pts.slice(i)] } : pa)) })
      }
    }
    const [kind, i] = document.elementsFromPoint(e.clientX, e.clientY).map((el) => el.closest?.('[data-move]')?.dataset.move.split(':')).find(Boolean) ?? []
    if (kind === 'text') setPending(reopen(Number(i)))
    else if (kind === 'sticker' && !page.stickers[i].src) setPending({ list: 'stickers', ...page.stickers[i], idx: Number(i) })
    else if (kind === 'shape') { const sh = page.shapes[i]; setPending({ list: 'shapes', ...sh, idx: Number(i), text: sh.text ?? '', align: sh.align ?? 'center' }) }
  }
  // Removing an item also removes the links that end on it.
  const without = (list, i) => ({ ...page, [list]: page[list].filter((_, n) => n !== i), links: links.filter((l) => !dangling(links, [page[list][i].id]).has(l.id)) })
  const eraseLink = (i) => tool === 'erase' && onChange({ ...page, links: links.filter((l) => !dangling(links, [links[i].id]).has(l.id)) })
  // A new text takes the toolbar color; a re-opened one keeps its own, and a branch has that of the text it comes from.
  const pendingColor = pending?.idx == null && !pending?.from ? color : pending.color ?? 'currentColor'
  const commitText = (value, next) => { // next: go on typing in a text branching off this one
    const { idx, x, y, w, h, id, from } = pending
    const text = value.trim()
    const { list } = pending
    if (list === 'shapes') { onChange({ ...page, shapes: page.shapes.map((s, i) => (i === idx ? { ...s, text } : s)) }); return setPending(null) }
    const rest = page[list].filter((_, i) => i !== idx)
    if (text || list === 'stickers') {
      const it = { id: id ?? uid(), x, y, w, h, text }
      const done = list === 'texts' ? { ...fit({ ...it, color: pendingColor, align: pending.align, valign: pending.valign, font: pending.font, size: pending.size, wrap: pending.wrap }), ...(from && { x }) } : { ...it, type: pending.type }
      const pg = { ...page, [list]: [...rest, done], ...(from && { links: [...links, { id: uid(), from, to: done.id, arrow: 'end' }] }) }
      onChange(pg)
      if (idx == null && tool !== 'move') { // a newly created element hands over to the move tool, a text selected and ready for Tab
        if (list === 'texts') selectNext.current = done.id
        onTool('move')
      }
      if (next) return branchText(pg, done)
    }
    else if (idx != null) onChange(without(list, idx))
    setPending(null)
  }
  useEffect(() => {
    const onKey = (e) => {
      const it = byId(selected)
      if (e.key === 'Delete' && tool === 'move' && group.length && !pending && !e.target.closest?.('input,textarea')) {
        const gone = dangling(links, group), keep = (x) => !gone.has(x.id)
        onChange({ ...page, strokes: page.strokes.filter(keep), texts: page.texts.filter(keep), shapes: page.shapes.filter(keep), stickers: page.stickers.filter(keep), paths: page.paths.filter(keep), links: links.filter(keep) })
        return setGroup([])
      }
      if (e.key === 'Tab' && it?.kind === 'shape' && tool === 'move' && !pending && !e.target.closest?.('input,textarea')) { // Tab copies the selected shape (no text) to its right, linked by an arrow
        e.preventDefault()
        const sh = page.shapes[it.i], copy = branch(page.shapes, sh)
        onChange({ ...page, shapes: [...page.shapes, copy], links: [...links, { id: uid(), from: sh.id, to: copy.id, arrow: 'end' }] })
        return setSelected(copy.id)
      }
      if (e.key === 'Tab' && it?.kind === 'text' && tool === 'move' && !pending && !e.target.closest?.('input,textarea')) {
        e.preventDefault()
        return branchText(page, page.texts[it.i])
      }
      if (e.key === 'Escape' || (e.key === 'Enter' && draft)) { setLive(null); setLiveShape(null); setLiveLine(null); setLinking(null); finish(); return }
      if (e.key !== 'Delete' || tool !== 'move' || !it || pending || e.target.closest?.('input,textarea')) return
      if (ptSel != null && it.kind === 'path' && page.paths[it.i].pts.length > 2) { // Delete on an anchor removes just that anchor
        onChange({ ...page, paths: page.paths.map((pa, n) => (n === it.i ? { ...pa, pts: pa.pts.filter((_, k) => k !== ptSel).map((q, k) => (k === ptSel && pa.pts[ptSel].m ? { ...q, m: true, c: pa.pts[ptSel].c } : q)) } : pa)) })
        return setPtSel(null)
      }
      onChange(it.kind === 'link' ? { ...page, links: links.filter((l) => !dangling(links, [selected]).has(l.id)) } : without(`${it.kind}s`, it.i))
      setSelected(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  // Tell the toolbar what is selected (move tool) and how to change it.
  useEffect(() => {
    const it = tool === 'move' && byId(selected)
    const edit = (patch) => { const l = `${it.kind}s`; onChange({ ...page, [l]: page[l].map((x) => (x.id !== selected ? x : it.kind === 'text' && ['size', 'font', 'align'].some((k) => k in patch) ? fit(x, patch) : { ...x, ...patch })) }) }
    const mine = group.length ? group : selected ? [selected] : []
    const ps = page.paths.filter((pa) => mine.includes(pa.id))
    const hit = gs.filter((g) => g.ids.some((i) => mine.includes(i)))
    const acts = tool === 'move' && {
      merge: ps.length > 1 && (() => { onChange(join(page, ps)); setGroup([]); setSelected(ps[0].id) }),
      group: mine.length > 1 && (() => onChange({ ...page, groups: [...gs.filter((g) => !hit.includes(g)), { id: uid(), ids: mine }] })),
      ungroup: hit.length > 0 && (() => onChange({ ...page, groups: gs.filter((g) => !hit.includes(g)) })),
    }
    onSelect?.(acts ? { ...(it && { kind: it.kind, it: page[`${it.kind}s`][it.i], edit }), acts } : null)
  }, [selected, group, page, tool])
  // Checklist stickers: ticking a box rewrites that line's "[ ] "/"[x] " prefix.
  const toggleLine = (id, n) => onChange({ ...page, stickers: page.stickers.map((st) => st.id !== id ? st : { ...st, text: st.text.split('\n').map((l, k) => k !== n ? l : /^\[x\] /i.test(l) ? l.replace(/^\[x\] /i, '[ ] ') : /^\[ \] /.test(l) ? l.replace('[ ] ', '[x] ') : `[x] ${l}`).join('\n') }) })
  const erase = (kind, i) => tool === 'erase' && onChange(without(kind, i))
  const pts = (s) => s.map((p) => p.join(',')).join(' ')

  return (
    <div style={print ? undefined : { position: 'fixed', inset: '105px 0 49px', zIndex: -1, pointerEvents: 'auto' }}>
      <div ref={canvas} style={{ position: 'relative', height: '100%' }}>
        <svg
          viewBox={frame ? `${frame.x} ${frame.y} ${frame.w} ${frame.h}` : undefined}
          style={print ? { display: 'block', width: frame?.w, height: frame?.h, maxWidth: '100%', maxHeight: '175mm' } /* shrinks to the paper, never enlarges */ : { display: 'block', width: '100%', height: '100%', touchAction: 'none', userSelect: 'none', cursor: tool === 'hand' || grab ? (grab ? 'grabbing' : 'grab') : tool === 'draw' || tool === 'pen' || tool === 'link' || tool === 'shape' || tool === 'line' || tool === 'image' ? 'crosshair' : tool === 'erase' ? 'default' : tool === 'rub' ? 'cell' : tool === 'move' ? 'move' : 'text' }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerLeave={() => setHover(null)}
          onClick={click}
          onDoubleClick={edit}
        >
          {grid && (
            <>
              <pattern id="canvas-grid" width={24 * zoom} height={24 * zoom} x={pan[0]} y={pan[1]} patternUnits="userSpaceOnUse">
                <path d={`M${24 * zoom} 0H0V${24 * zoom}`} fill="none" stroke="var(--gr-color-border-default)" strokeWidth="1" />
              </pattern>
              <rect width="100%" height="100%" fill="url(#canvas-grid)" pointerEvents="none" />
            </>
          )}
          <g ref={world} transform={`translate(${pan[0]} ${pan[1]}) scale(${zoom})`}>
          {[...shown.shapes, ...(liveShape ? [box(liveShape, shapeKind, color, radius, dash)] : [])].map((sh, i) => (
            <g key={`s${i}`} data-move={`shape:${i}`} onClick={() => erase('shapes', i)} style={tool === 'erase' ? { cursor: 'pointer' } : undefined}>
              <ShapeMark s={sh} />
              {/* the outline is thin, so a transparent fill makes the whole shape grabbable */}
              {(tool === 'erase' || tool === 'move' || tool === 'link') && <ShapeMark s={sh} hit />}
            </g>
          ))}
          {[...shown.strokes, ...(live ? [{ pts: live, color, w: weight, dash }] : [])].map((s, i) => (
            <g key={i} data-move={`stroke:${i}`} onClick={() => erase('strokes', i)} style={tool === 'erase' ? { cursor: 'pointer' } : undefined}>
              <polyline points={pts(s.pts ?? s)} fill="none" stroke={s.color ?? 'currentColor'} strokeWidth={s.w ?? 3} strokeDasharray={dashArray(s.dash, s.w ?? 3)} filter={fx(s.dash)} {...flow(s.dash, s.w ?? 3)} strokeLinecap="round" strokeLinejoin="round" />
              {/* wider invisible copy so thin strokes are easy to hit */}
              {(tool === 'erase' || tool === 'move' || tool === 'link') && <polyline points={pts(s.pts ?? s)} fill="none" stroke="transparent" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />}
            </g>
          ))}
          {[...shown.paths, ...(draft ? [{ ...draft, color, w: weight, dash }] : []), ...(liveLine ? [{ ...segment(liveLine), color, w: weight, dash }] : [])].map((pa, i) => (
            <g key={`p${i}`} data-move={`path:${i}`} onClick={() => erase('paths', i)} style={tool === 'erase' ? { cursor: 'pointer' } : undefined}>
              <path d={pathD(pa)} fill="none" stroke={pa.color ?? 'currentColor'} strokeWidth={pa.w ?? 3} strokeDasharray={dashArray(pa.dash, pa.w ?? 3)} filter={fx(pa.dash)} {...flow(pa.dash, pa.w ?? 3)} strokeLinecap="round" strokeLinejoin="round" />
              {(tool === 'erase' || tool === 'move' || tool === 'link') && <path d={pathD(pa)} fill="none" stroke="transparent" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />}
            </g>
          ))}
          {draft && draft.pts.map((q, i) => <circle key={`d${i}`} cx={q.p[0]} cy={q.p[1]} r={(i ? 4 : 6) / zoom} fill="var(--gr-color-surface-sunken)" stroke="var(--gr-color-text-default)" strokeWidth={1 / zoom} pointerEvents="none" />)}
          {/* userSpaceOnUse: a straight stroke has a zero-height bbox, which would clip a bbox-relative filter region away */}
          <defs><filter id="pencil" filterUnits="userSpaceOnUse" x="-20000" y="-20000" width="40000" height="40000"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale="3" result="d" /><feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.5 1.9" result="g" /><feComposite in="d" in2="g" operator="in" /></filter></defs>
          {shown.links.map((l, i) => {
            const r = linkRoute(l)
            if (!r) return null
            const { d, heads } = drawLink(r, l.arrow)
            return (
              <g key={`l${i}`} data-move={`link:${i}`} color={l.color} onClick={() => eraseLink(i)} style={tool === 'erase' ? { cursor: 'pointer' } : undefined}>
                <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray={dashArray(l.dash, 2)} filter={fx(l.dash)} {...flow(l.dash, 2)} />
                {l.dash === 'current' && !print && <Current d={d} />}
                {heads.map((h, n) => <path key={n} d={h} fill="currentColor" />)}
                {(tool === 'erase' || tool === 'move' || tool === 'link') && <path d={d} fill="none" stroke="transparent" strokeWidth="16" />}
              </g>
            )
          })}
          {linking && linkRoute(linking) && <path d={drawLink(linkRoute(linking)).d} fill="none" stroke={color} strokeWidth="2" strokeDasharray="6 4" />}
          {pending?.from && (() => { // the link a branching text will get
            const r = routeOf({ from: pending.from, to: pending.id }, (id) => (id === pending.id ? pending.live ?? bounds(pending, 'text') : byId(id)?.b))
            if (!r) return null
            const { d, heads } = drawLink(r, 'end')
            return <g pointerEvents="none"><path d={d} fill="none" stroke="currentColor" strokeWidth="2" />{heads.map((h, n) => <path key={n} d={h} fill="currentColor" />)}</g>
          })()}
          {shown.shapes.map((sh, i) => sh.text && !(pending?.list === 'shapes' && pending.idx === i) && (
            <foreignObject key={`st${sh.id}`} {...crisp(sh, zoom)} pointerEvents="none">
              <div style={{ zoom, width: sh.w, height: sh.h, display: 'flex', flexDirection: 'column', justifyContent: VALIGNS[sh.valign ?? 'middle'], padding: '0 12px', boxSizing: 'border-box' }}><div style={{ font: 'inherit', fontFamily: FONTS[sh.font], fontSize: sh.size ?? 18, color: sh.textColor, whiteSpace: 'pre-wrap', overflow: 'hidden', wordBreak: 'break-word', textAlign: sh.align ?? 'center', maxHeight: '100%' }}>{inline(sh.text)}</div></div>
            </foreignObject>
          ))}
          {shown.texts.map((t, i) => pending?.list === 'texts' && pending.idx === i ? null : (
            <foreignObject key={t.id} data-move={`text:${i}`} {...crisp(t, zoom)} onClick={() => erase('texts', i)} style={{ overflow: t.wrap == null ? undefined : 'visible', cursor: tool === 'erase' ? 'pointer' : undefined }}>
              <div style={{ zoom, width: t.w, height: t.h, display: 'flex', flexDirection: 'column', justifyContent: VALIGNS[t.valign ?? 'top'] }}><div style={{ font: 'inherit', fontFamily: FONTS[t.font], fontSize: t.size ?? 18, color: t.color, wordBreak: 'break-word', textAlign: t.align, ...textFlow(t) }}>{inline(t.text)}</div></div>
            </foreignObject>
          ))}
          {shown.stickers.map((t, i) => pending?.list === 'stickers' && pending.idx === i ? null : (
            <foreignObject key={t.id} data-move={`sticker:${i}`} {...crisp(t, zoom)} onClick={() => erase('stickers', i)} style={tool === 'erase' ? { cursor: 'pointer' } : undefined}>
              <div style={{ zoom, width: t.w, height: t.h }}>{t.src ? <img src={t.src} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'fill', display: 'block' }} /> : <div className="sticker">{stickerBody(t, toggleLine)}</div>}</div>
            </foreignObject>
          ))}
          {tool === 'move' && !drag && hover !== selected && byId(hover) && (() => { const b = byId(hover).b; return <rect x={b.x - 4} y={b.y - 4} width={b.w + 8} height={b.h + 8} fill="none" stroke="var(--gr-color-text-default)" strokeOpacity=".4" pointerEvents="none" /> })()}
          {tool === 'move' && group.map((id) => byId(id) && <rect key={id} x={byId(id).b.x - 4} y={byId(id).b.y - 4} width={byId(id).b.w + 8} height={byId(id).b.h + 8} fill="none" stroke="var(--gr-color-text-default)" strokeDasharray="4 3" pointerEvents="none" />)}
          {marquee && <rect x={Math.min(marquee.from[0], marquee.to[0])} y={Math.min(marquee.from[1], marquee.to[1])} width={Math.abs(marquee.to[0] - marquee.from[0])} height={Math.abs(marquee.to[1] - marquee.from[1])} fill="var(--gr-color-text-default)" fillOpacity=".06" stroke="var(--gr-color-text-default)" strokeDasharray="4 3" pointerEvents="none" />}
          {tool === 'move' && byId(selected) && (() => {
            const { b, kind } = byId(selected), hs = 9 / zoom
            return (
              <>
                <rect x={b.x - 4} y={b.y - 4} width={b.w + 8} height={b.h + 8} fill="none" stroke="var(--gr-color-text-default)" strokeDasharray="5 3" pointerEvents="none" />
                {anc && byId(itemOf(shown.links[anc.i], anc.end)) && (() => { const t = byId(itemOf(shown.links[anc.i], anc.end)).b; return <rect x={t.x} y={t.y} width={t.w} height={t.h} fill="var(--gr-color-text-default)" fillOpacity=".08" stroke="var(--gr-color-text-default)" strokeWidth={2 / zoom} pointerEvents="none" /> })()}
                {anc && (() => { // while an end is dragged: the middle of each side of its item, ringed when the end is on it
                  const l = shown.links[anc.i], it = byId(itemOf(l, anc.end))
                  if (!it || it.kind === 'link') return null
                  const p = linkRoute(l)[anc.end === 'fa' ? 's' : 't'].p
                  return middles(it.b).map(([x, y], n) => {
                    const on = Math.hypot(p[0] - x, p[1] - y) < .5, size = (on ? 22 : 9) / zoom // ringed: wider than the handle drawn over it
                    return <rect key={`m${n}`} x={x - size / 2} y={y - size / 2} width={size} height={size} fill={on ? 'none' : 'var(--gr-color-surface-sunken)'} stroke="var(--gr-color-text-default)" strokeWidth={(on ? 2 : 1) / zoom} pointerEvents="none" />
                  })
                })()}
                {kind === 'link' && (() => { const l = shown.links[byId(selected).i]; const { s, t } = linkRoute(l); return [s.p, t.p].map((p, n) => <circle key={n} data-anchor={n ? 'ta' : 'fa'} cx={p[0]} cy={p[1]} r={(anc?.end === (n ? 'ta' : 'fa') ? 8 : 6) / zoom} fill={anc?.end === (n ? 'ta' : 'fa') ? 'var(--gr-color-text-default)' : 'var(--gr-color-surface-sunken)'} stroke="var(--gr-color-text-default)" strokeWidth={1 / zoom} style={{ cursor: 'grab' }} />) })()}
                {kind === 'path' && shown.paths[byId(selected).i].pts.map((q, i) => (
                  <Fragment key={`a${i}`}>
                    {q.h && [1, -1].map((sg) => (
                      <Fragment key={sg}>
                        <line x1={q.p[0]} y1={q.p[1]} x2={q.p[0] + sg * q.h[0]} y2={q.p[1] + sg * q.h[1]} stroke="var(--gr-color-text-default)" strokeWidth={1 / zoom} pointerEvents="none" />
                        <circle data-hd={`${i},${sg}`} cx={q.p[0] + sg * q.h[0]} cy={q.p[1] + sg * q.h[1]} r={3.5 / zoom} fill="var(--gr-color-text-default)" style={{ cursor: 'grab' }} />
                      </Fragment>
                    ))}
                    <rect data-pt={`${i}`} x={q.p[0] - 4 / zoom} y={q.p[1] - 4 / zoom} width={8 / zoom} height={8 / zoom} rx={q.h ? 4 / zoom : 0} fill={ptSel === i ? 'var(--gr-color-text-default)' : 'var(--gr-color-surface-sunken)'} stroke="var(--gr-color-text-default)" strokeWidth={1 / zoom} style={{ cursor: 'grab' }} />
                  </Fragment>
                ))}
                {/* a line is resized by its two ends; corner handles would cover them */}
                {kind !== 'link' && !(kind === 'path' && isLine(shown.paths[byId(selected).i])) && [[0, 0], [1, 0], [0, 1], [1, 1]].map(([cx, cy]) => (
                  <rect key={`${cx}${cy}`} data-corner={`${cx},${cy}`} x={b.x - 4 + cx * (b.w + 8) - hs / 2} y={b.y - 4 + cy * (b.h + 8) - hs / 2} width={hs} height={hs} fill="var(--gr-color-surface-sunken)" stroke="var(--gr-color-text-default)" strokeWidth={1 / zoom} style={{ cursor: cx === cy ? 'nwse-resize' : 'nesw-resize' }} />
                ))}
              </>
            )
          })()}
          </g>
        </svg>
        {pending && (
          <div style={{ position: 'absolute', ...editBox(pending, zoom, pan), borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--gr-color-text-default)', color: pending.list === 'texts' ? pendingColor : 'var(--gr-color-text-default)', background: 'transparent', boxSizing: 'border-box', ...(pending.list === 'stickers' && { background: 'var(--sticker-bg)' }) }}>
            {pending.list !== 'stickers' && (
              <div style={{ position: 'absolute', bottom: '100%', left: 0, marginBottom: 4, display: 'flex', gap: 4 }}>
                {[['**', 'B', tr('Bold'), { fontWeight: 700 }], ['*', 'I', tr('Italic'), { fontStyle: 'italic' }]].map(([m, l, title, st]) => (
                  <button key={m} type="button" title={title} aria-label={title} style={{ width: 28, height: 28, ...st }} onMouseDown={(e) => { e.preventDefault(); wrapSel(e.target.closest('div').parentElement.querySelector('textarea'), m) }}>{l}</button>
                ))}
              </div>
            )}
            {pending.list === 'stickers' && pending.type === 'checklist' ? (
              <ChecklistEditor text={pending.text} size={14 * zoom} onCommit={commitText} onCancel={() => setPending(null)} />
            ) : <textarea
              key={pending.id}
              autoFocus
              aria-label={pending.list === 'stickers' ? tr('Sticker markdown') : tr('Text')}
              defaultValue={pending.text}
              onInput={(e) => pending.list === 'texts' && setPending(typing(pending, e.target.value))}
              onBlur={(e) => (e.target.dataset.cancel ? setPending(null) : e.target.dataset.done || commitText(e.target.value))}
              onKeyDown={(e) => {
                if (e.key === 'Tab' && pending.list === 'shapes') { // Tab again: save this text, add a linked copy of the shape and type in it
                  e.preventDefault()
                  e.target.dataset.done = 1
                  const sh = page.shapes[pending.idx], copy = branch(page.shapes, sh)
                  onChange({ ...page, shapes: [...page.shapes.map((s, i) => (i === pending.idx ? { ...s, text: e.target.value.trim() } : s)), copy], links: [...links, { id: uid(), from: sh.id, to: copy.id, arrow: 'end' }] })
                  setSelected(copy.id)
                  return setPending({ list: 'shapes', ...copy, idx: page.shapes.length, text: '', align: copy.align ?? 'center' })
                }
                if (e.key === 'Tab' && pending.list === 'texts') { // the same from a text; an empty one has nothing to branch off
                  e.preventDefault()
                  if (!e.target.value.trim()) return
                  e.target.dataset.done = 1
                  return commitText(e.target.value, true)
                }
                if ((e.ctrlKey || e.metaKey) && 'bi'.includes(e.key.toLowerCase()) && pending.list !== 'stickers') { e.preventDefault(); wrapSel(e.target, e.key.toLowerCase() === 'b' ? '**' : '*') }
                if (e.key === 'Escape') { e.target.dataset.cancel = 1; e.target.blur() } }} // Esc drops the new element (or the edit)
              style={{ width: '100%', height: '100%', boxSizing: 'border-box', resize: 'none', border: 0, outline: 0, boxShadow: 'none', padding: 4, margin: 0, background: 'transparent', color: pending.textColor ?? 'inherit', font: 'inherit', fontFamily: FONTS[pending.font], fontSize: (pending.size ?? 18) * zoom, textAlign: pending.align, ...(pending.list === 'texts' && { overflow: 'hidden', textRendering: 'geometricPrecision', whiteSpace: pending.wrap ? 'pre-wrap' : 'pre' }) }}
            />}
            {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([cx, cy]) => (
              <span
                key={`${cx}${cy}`}
                onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId) }} // preventDefault keeps the textarea focused
                onPointerMove={(e) => {
                  if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
                  const r = e.currentTarget.parentElement.getBoundingClientRect()
                  const x2 = cx ? e.clientX : r.right, y2 = cy ? e.clientY : r.bottom
                  const x1 = cx ? r.left : e.clientX, y1 = cy ? r.top : e.clientY
                  if (x2 - x1 < 40 || y2 - y1 < 30) return
                  const o = pending.live ?? pending, e0 = pending.list === 'texts' ? EDGE : 0, w = Math.round((x2 - x1 - 2 * e0 - (e0 && CARET)) / zoom)
                  setPending({ ...pending, live: undefined, x: o.x + Math.round((x1 - r.left) / zoom), y: o.y + Math.round((y1 - r.top) / zoom), w, h: Math.round((y2 - y1 - 2 * e0) / zoom), ...(e0 && { wrap: w }) })
                }}
                onPointerUp={(e) => pending.list === 'texts' && !pending.live && setPending(typing(pending, e.currentTarget.parentElement.querySelector('textarea').value))}
                style={{ position: 'absolute', [cx ? 'right' : 'left']: -5, [cy ? 'bottom' : 'top']: -5, width: 9, height: 9, background: 'var(--gr-color-surface-sunken)', border: '1px solid var(--gr-color-text-default)', cursor: cx === cy ? 'nwse-resize' : 'nesw-resize', touchAction: 'none' }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

const ZOOM_STEP = 1.25
const clampZoom = (z) => Math.min(4, Math.max(0.25, z))
// Zoom buttons as paginator items; ZoomBar floats them at the paginator's spot for pages that have no paginator.
export const ZoomItems = ({ zoom, setZoom }) => (
  <>
    <Pagination.Item>
      <Button variant="secondary" aria-label={tr('Zoom out')} disabled={zoom <= 0.25} onClick={() => setZoom(clampZoom(zoom / ZOOM_STEP))}>−</Button>
    </Pagination.Item>
    <Pagination.Item>
      <Button variant="secondary" aria-label={tr('Zoom in')} disabled={zoom >= 4} onClick={() => setZoom(clampZoom(zoom * ZOOM_STEP))}>+</Button>
    </Pagination.Item>
  </>
)
export const ZoomBar = (props) => (
  <Pagination aria-label={tr('Zoom')} style={{ position: 'fixed', left: 0, right: 0, bottom: 110, display: 'flex', justifyContent: 'center' }}>
    <Pagination.List style={{ background: 'var(--gr-color-surface-sunken)', borderRadius: 8, padding: 4 }}>
      <ZoomItems {...props} />
    </Pagination.List>
  </Pagination>
)

const ICONS = {
  hand: 'M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15',
  move: 'M4 4l7.07 17 2.51-7.39L21 11.07z',
  draw: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  text: 'M4 7V4h16v3M9 20h6M12 4v16',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  link: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
  rub: 'M7 21h10M19 8l-8.5 8.5a2 2 0 0 1-2.8 0l-3.2-3.2a2 2 0 0 1 0-2.8L13 2l6 6z',
  erase: 'M20 20H9l-5.3-5.3a1 1 0 0 1 0-1.4l9-9a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L12 20M7 11l6 6',
  undo: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  clear: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14',
  weight: 'M3 5h18M3 11h18M3 18h18',
  fill: 'M4 4h16v16H4zM4 12L12 4M4 20L20 4M12 20l8-8',
  size: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
  dash: 'M3 12h3M10 12h4M18 12h3',
  smooth: 'M2 12c3-8 6-8 10 0s7 8 10 0',
  sticker: 'M4 4h16v10l-6 6H4zM14 20v-6h6',
  image: 'M3 3h18v18H3zM3 16l5-5 5 5 3-3 5 5M9 8m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0',
  grid: 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
  radius: 'M4 20V10a6 6 0 0 1 6-6h10',
  align: 'M3 5h18M3 10h18M3 15h18M3 20h18',
  pen: 'M12 19l7-7 3 3-7 7zM18 13l-1.5-7.5L2 2l3.5 14.5L13 18zM2 2l7.6 7.6M11 11m-1 0a1 1 0 1 0 2 0a1 1 0 1 0-2 0',
  group: 'M3 3h7v7H3zM14 14h7v7h-7zM10 6.5h4v4M6.5 10v4h4',
  ungroup: 'M3 3h7v7H3zM14 14h7v7h-7z',
  merge: 'M8 8m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M16 16m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0',
  line: 'M4 20L20 4',
  shape: 'M3 3h9v9H3zM15 15m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0',
}
const Icon = ({ name }) => <svg viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
// Where the editor of `pending` sits on screen. Around a text it leaves room for its border and padding, so the letters do not move, and for the caret.
const EDGE = 5, CARET = 2
const editBox = ({ list, live, ...p }, zoom, pan) => {
  const { x, y, w, h } = live ?? p, e = list === 'texts' ? EDGE : 0
  return { left: x * zoom + pan[0] - e, top: y * zoom + pan[1] - e, width: w * zoom + 2 * e + (e && CARET), height: h * zoom + 2 * e }
}
// geometricPrecision: glyph widths scale evenly, so lines break at the same words at every zoom.
// How a text's lines flow: a fitted one breaks at its wrap width (its box may be narrower, so it hangs from the aligned side), an old one at its box.
const textFlow = ({ wrap, align }) => wrap == null ? { whiteSpace: 'pre-wrap', overflow: 'hidden', maxHeight: '100%' }
  : { textRendering: 'geometricPrecision', whiteSpace: wrap ? 'pre-wrap' : 'pre', width: wrap || 'max-content', alignSelf: { center: 'center', right: 'flex-end' }[align] ?? 'flex-start' }
// A text's content as DOM nodes, the same ones `inline` renders, to measure it.
const textNodes = (text) => inline(text).map((p) => typeof p === 'string' ? p : Object.assign(document.createElement(p.type), { textContent: p.props.children }))
// Bold/italic on the textarea selection: wrap it in ** or *; if already wrapped, unwrap it.
const wrapSel = (ta, m) => {
  const { selectionStart: a, selectionEnd: b, value: v } = ta
  if (a === b) return
  if (v.slice(a - m.length, a) === m && v.slice(b, b + m.length) === m && !(m === '*' && (v[a - 2] === '*' || v[b + 1] === '*'))) {
    ta.setRangeText(v.slice(a, b), a - m.length, b + m.length, 'select')
  } else ta.setRangeText(m + v.slice(a, b) + m, a, b, 'select')
  ta.dispatchEvent(new Event('input', { bubbles: true })) // setRangeText is silent; the box has to follow the text
}
const STICKER_TYPES = { markdown: 'Markdown', checklist: 'Checklist', text: 'Text' }
const stickerBody = (t, toggle) => t.type === 'checklist'
  ? t.text.split('\n').map((l, n) => l.trim() && { l, n }).filter(Boolean).map(({ l, n }) => (
    <label key={n} style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}>
      <input type="checkbox" checked={/^\[x\] /i.test(l)} onPointerDown={(e) => e.stopPropagation()} onChange={() => toggle(t.id, n)} />
      <span style={/^\[x\] /i.test(l) ? { textDecoration: 'line-through', opacity: 0.6 } : undefined}>{l.replace(/^\[[ x]\] /i, '')}</span>
    </label>))
  : t.type === 'text' ? <div style={{ whiteSpace: 'pre-wrap' }}>{t.text}</div> : <Markdown text={t.text} />
// Checklist editing: one row per item, each a checkbox and its text. Stored as "[x] text" / "[ ] text" lines.
const parseRows = (text = '') => text.split('\n').filter((l) => l.trim()).map((l) => ({ done: /^\[x\] /i.test(l), text: l.replace(/^\[[ x]\] /i, '') }))
function ChecklistEditor({ text, size, onCommit, onCancel }) {
  const [rows, setRows] = useState(() => parseRows(text).concat(parseRows(text).length ? [] : [{ done: false, text: '' }]))
  const [focus, setFocus] = useState(0)
  const refs = useRef([])
  const cancelled = useRef(false)
  useEffect(() => { refs.current[focus]?.focus() }, [focus, rows.length])
  const set = (i, patch) => setRows(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)))
  const key = (e, i) => {
    if (e.key === 'Escape') { cancelled.current = true; onCancel() }
    else if (e.key === 'Enter') { e.preventDefault(); setRows([...rows.slice(0, i + 1), { done: false, text: '' }, ...rows.slice(i + 1)]); setFocus(i + 1) }
    else if (e.key === 'Backspace' && !rows[i].text && rows.length > 1) { e.preventDefault(); setRows(rows.filter((_, n) => n !== i)); setFocus(Math.max(0, i - 1)) }
  }
  return (
    <div
      onBlur={(e) => { if (!cancelled.current && !e.currentTarget.contains(e.relatedTarget)) onCommit(rows.filter((r) => r.text.trim()).map((r) => `${r.done ? '[x]' : '[ ]'} ${r.text.trim()}`).join('\n')) }}
      style={{ height: '100%', overflow: 'auto', padding: 4, boxSizing: 'border-box', fontSize: size }}
    >
      {rows.map((r, i) => (
        <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={r.done} onChange={() => set(i, { done: !r.done })} />
          <input ref={(el) => (refs.current[i] = el)} aria-label={tr('Checklist item')} value={r.text} onChange={(e) => set(i, { text: e.target.value })} onKeyDown={(e) => key(e, i)} style={{ flex: 1, minWidth: 0, border: 0, outline: 0, boxShadow: 'none', background: 'transparent', color: 'inherit', font: 'inherit' }} />
        </div>
      ))}
    </div>
  )
}
// Tool groups, divided by a pipe: positionable | drawables | textables | mind maps | others.
const GROUPS = [[['hand', 'Hand'], ['move', 'Select']], [['draw', 'Draw'], ['pen', 'Pen'], ['line', 'Line'], ['shape', 'Shape']], [['text', 'Text'], ['sticker', 'Sticker'], ['image', 'Image']], [['link', 'Link']], [['erase', 'Eraser'], ['rub', 'Rubber']]]
const TOOL_KEYS = { hand: '1', move: '2', link: '5' } // tool -> the key that selects it, also shown on its button
const WEIGHTS = [1, 2, 3, 5, 8]
const RADII = [0, 8, 16, 32]
const VALIGNS = { top: 'flex-start', middle: 'center', bottom: 'flex-end' } // vertical alignment -> flex justify
const FONTS = { Default: 'inherit', Serif: 'Georgia, serif', Mono: 'ui-monospace, monospace', Handwriting: '"Comic Sans MS", cursive' }
const SIZES = [12, 14, 18, 24, 32, 48]
const ALIGNS = { left: 'Left', center: 'Center', right: 'Right', justify: 'Justify' }
const PRESSED = { backgroundColor: 'var(--gr-toolbar-button-background-active)' }
const Separator = () => <span role="separator" aria-orientation="vertical" style={{ alignSelf: 'stretch', borderLeft: '1px solid var(--gr-toolbar-border)' }} />

// Undo/redo of one canvas: `change` replaces `set` for edits; the stacks reset when `key` (the page shown) changes.
export function useHistory(value, set, key) {
  const h = useRef({ past: [], future: [] })
  const [, bump] = useState(0)
  const cur = useRef()
  cur.current = value
  useEffect(() => { h.current = { past: [], future: [] }; bump((n) => n + 1) }, [key])
  const move = (from, to) => { if (!h.current[from].length) return; h.current[to].push(cur.current); set(h.current[from].pop()); bump((n) => n + 1) }
  const api = {
    canUndo: h.current.past.length > 0,
    canRedo: h.current.future.length > 0,
    undo: () => move('past', 'future'),
    redo: () => move('future', 'past'),
    change: (next) => { h.current.past.push(cur.current); h.current.future = []; set(next); bump((n) => n + 1) },
  }
  const latest = useRef()
  latest.current = api
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.target.closest?.('input, textarea, select, [contenteditable]')) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) latest.current.undo()
      else if (k === 'y' || (k === 'z' && e.shiftKey)) latest.current.redo()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return api
}

// Drawing controls shared by the note and unbound-page editors: toolbar, with the color and smoothness option bars below it.
export function Tools({ tool, setTool, smooth, setSmooth, weight, setWeight, dash: d0, setDash, stickerType, setStickerType, rubSize, setRubSize, radius, setRadius, shapeKind, setShapeKind, arrowKind, setArrowKind, color: c0, setColor: set0, grid, setGrid, onClear, sel, history }) {
  // With the move tool the controls act on the selected element: only those it has are enabled, and they show its values.
  const moving = tool === 'move'
  const kind = moving ? sel?.kind : { draw: 'stroke', pen: 'path', line: 'path', shape: 'shape', text: 'text', link: 'link', sticker: 'sticker' }[tool]
  const can = { color: ['stroke', 'path', 'shape', 'text', 'link'].includes(kind), weight: kind === 'stroke' || kind === 'path', dash: ['stroke', 'path', 'shape', 'link'].includes(kind), shape: kind === 'shape', arrow: kind === 'link', align: kind === 'text' || (moving && kind === 'shape'), stype: kind === 'sticker' }
  can.radius = false // set below, once the shape kind is known
  const vis = (k) => can[k]
  const it = moving && sel?.it
  const color = it ? it.color ?? 'currentColor' : c0
  const setColor = (v) => (it ? sel.edit({ color: v }) : set0(v))
  const w0 = weight
  weight = it ? it.w ?? 3 : w0
  const setW = (v) => (it ? sel.edit({ w: v }) : setWeight(v))
  const dash = it ? it.dash ?? 'solid' : d0 === 'current' && kind !== 'link' ? 'solid' : d0
  const setD = (v) => (it ? sel.edit({ dash: v }) : setDash(v))
  const sk = it ? it.kind : shapeKind
  const setSk = (v) => (it ? sel.edit({ kind: v }) : setShapeKind(v))
  const rad = it ? it.r ?? 0 : radius
  const setRad = (v) => (it ? sel.edit({ r: v }) : setRadius(v))
  can.radius = can.shape && sk !== 'circle'
  const ak = it ? it.arrow ?? 'none' : arrowKind
  const setAk = (v) => (it ? sel.edit({ arrow: v }) : setArrowKind(v))
  const va = it?.valign ?? (kind === 'shape' ? 'middle' : 'top')
  const al = it?.align ?? (it && kind === 'shape' ? 'center' : 'left')
  const st = it ? it.type ?? 'markdown' : stickerType
  const setSt = (v) => (it ? sel.edit({ type: v }) : setStickerType(v))
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable]')) return
      const hit = Object.keys(TOOL_KEYS).find((k) => TOOL_KEYS[k] === e.key)
      if (hit) setTool(hit)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setTool])
  return (
    <Toolbar>
      <Toolbar.Bar aria-label={tr('Drawing toolbar')}>
        {GROUPS.map((group, g) => (
          <Fragment key={g}>
            {g > 0 && <Separator />}
            {group.map(([t, label]) => (
              <Toolbar.Button key={t} aria-label={tr(label)} title={TOOL_KEYS[t] ? `${tr(label)} (${TOOL_KEYS[t]})` : tr(label)} aria-keyshortcuts={TOOL_KEYS[t]} aria-pressed={tool === t} style={{ position: 'relative', ...(tool === t && PRESSED) }} onClick={() => setTool(t)}>
                <Icon name={t} />
                {TOOL_KEYS[t] && <span aria-hidden="true" style={{ position: 'absolute', right: 3, bottom: 2, fontSize: 9, lineHeight: 1, pointerEvents: 'none' }}>{TOOL_KEYS[t]}</span>}
              </Toolbar.Button>
            ))}
          </Fragment>
        ))}
        <Separator />
        {[['merge', 'Merge'], ['group', 'Group'], ['ungroup', 'Ungroup']].map(([a, label]) => (
          <Toolbar.Button key={a} aria-label={tr(label)} title={tr(label)} disabled={!sel?.acts?.[a]} onClick={() => sel.acts[a]()}><Icon name={a} /></Toolbar.Button>
        ))}
        <Separator />
        <Toolbar.Button aria-label={tr('Undo')} title={`${tr('Undo')} (Ctrl+Z)`} disabled={!history.canUndo} onClick={history.undo}><Icon name="undo" /></Toolbar.Button>
        <Toolbar.Button aria-label={tr('Redo')} title={`${tr('Redo')} (Ctrl+Y)`} disabled={!history.canRedo} onClick={history.redo}><Icon name="redo" /></Toolbar.Button>
        <Toolbar.Button aria-label={tr('Grid')} title={tr('Grid')} aria-pressed={grid} style={grid ? PRESSED : undefined} onClick={() => setGrid(!grid)}><Icon name="grid" /></Toolbar.Button>
        <Toolbar.Button aria-label={tr('Clear')} title={tr('Clear')} onClick={onClear}><Icon name="clear" /></Toolbar.Button>
        <span style={{ marginLeft: 'auto' }} />
        {vis('color') && (
          <Toolbar.Button panel="color" aria-label={tr('Stroke color')} title={tr('Stroke color')}>
            <span className="gr-toolbar__swatch" style={{ '--gr-toolbar-swatch': color }} />
          </Toolbar.Button>
        )}
        {vis('weight') && <Toolbar.Button panel="weight" aria-label={tr('Stroke weight')} title={tr('Stroke weight')}><Icon name="weight" /></Toolbar.Button>}
        {vis('dash') && <Toolbar.Button panel="dash" aria-label={tr('Stroke type')} title={tr('Stroke type')}><Icon name="dash" /></Toolbar.Button>}
        {can.stype && <Toolbar.Button panel="stype" aria-label={tr('Sticker type')} title={tr('Sticker type')}><Icon name="sticker" /></Toolbar.Button>}
        {tool === 'rub' && <Toolbar.Button panel="rub" aria-label={tr('Rubber size')} title={tr('Rubber size')}><Icon name="size" /></Toolbar.Button>}
        {tool === 'draw' && <Toolbar.Button panel="smooth" aria-label={tr('Smoothness')} title={tr('Smoothness')}><Icon name="smooth" /></Toolbar.Button>}
        {moving && can.shape && <Toolbar.Button panel="shape" aria-label={tr('Shape')} title={tr('Shape')}><Icon name="shape" /></Toolbar.Button>}
        {moving && can.shape && <Toolbar.Button panel="fill" aria-label={tr('Background color')} title={tr('Background color')}><Icon name="fill" /></Toolbar.Button>}
        {moving && can.shape && <Toolbar.Button panel="tcolor" aria-label={tr('Text color')} title={tr('Text color')}><Icon name="text" /></Toolbar.Button>}
        {can.radius && <Toolbar.Button panel="radius" aria-label={tr('Border radius')} title={tr('Border radius')}><Icon name="radius" /></Toolbar.Button>}
        {can.align && <Toolbar.Button panel="align" aria-label={tr('Text alignment')} title={tr('Text alignment')}><Icon name="align" /></Toolbar.Button>}
        {moving && can.align && <Toolbar.Button panel="font" aria-label={tr('Font')} title={tr('Font')}><Icon name="text" /></Toolbar.Button>}
        {vis('arrow') && <Toolbar.Button panel="arrow" aria-label={tr('Arrowheads')} title={tr('Arrowheads')}><Icon name="arrow" /></Toolbar.Button>}
      </Toolbar.Bar>
      {can.weight && (
        <Toolbar.Bar panel="weight" aria-label={tr('Stroke weight options')}>
          {WEIGHTS.map((w) => (
            <Toolbar.Button key={w} aria-label={`${w}px`} title={`${w}px`} aria-pressed={weight === w} style={weight === w ? PRESSED : undefined} onClick={() => setW(w)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18" stroke="currentColor" strokeWidth={w} strokeLinecap="round" /></svg>
            </Toolbar.Button>
          ))}
        </Toolbar.Bar>
      )}
      {can.dash && (
        <Toolbar.Bar panel="dash" aria-label={tr('Stroke type options')}>
          {Object.entries(DASHES).filter(([key]) => key !== 'current' || kind === 'link').map(([key, label]) => (
            <Toolbar.Button key={key} aria-label={tr(label)} title={tr(label)} aria-pressed={dash === key} style={dash === key ? PRESSED : undefined} onClick={() => setD(key)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeDasharray={dashArray(key, 3)} {...flow(key, 3)} opacity={key === 'pencil' ? 0.6 : 1} />{key === 'current' && <circle cx="12" cy="12" r="5" fill="currentColor" />}</svg>
            </Toolbar.Button>
          ))}
        </Toolbar.Bar>
      )}
      {can.stype && (
        <Toolbar.Bar panel="stype" aria-label={tr('Sticker type options')}>
          {Object.entries(STICKER_TYPES).map(([key, label]) => (
            <Toolbar.Button key={key} aria-pressed={st === key} style={{ aspectRatio: 'auto', padding: '0 12px', ...(st === key ? PRESSED : null) }} onClick={() => setSt(key)}>{tr(label)}</Toolbar.Button>
          ))}
        </Toolbar.Bar>
      )}
      {tool === 'rub' && (
        <Toolbar.Bar panel="rub" aria-label={tr('Rubber size options')}>
          {RUBS.map((n) => (
            <Toolbar.Button key={n} aria-label={`${n}px`} title={`${n}px`} aria-pressed={rubSize === n} style={rubSize === n ? PRESSED : undefined} onClick={() => setRubSize(n)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r={n / 4 + 2} fill="none" stroke="currentColor" strokeWidth="2" /></svg>
            </Toolbar.Button>
          ))}
        </Toolbar.Bar>
      )}
      {tool === 'draw' && (
        <Toolbar.Bar panel="smooth" aria-label={tr('Smoothness options')}>
          {Object.entries(SMOOTHNESS).map(([key, { label }]) => (
            <Toolbar.Button key={key} aria-pressed={smooth === key} style={{ aspectRatio: 'auto', padding: '0 12px', ...(smooth === key ? PRESSED : null) }} onClick={() => setSmooth(key)}>{tr(label)}</Toolbar.Button>
          ))}
        </Toolbar.Bar>
      )}
      {can.align && (
        <Toolbar.Bar panel="align" aria-label={tr('Text alignment options')}>
          {Object.entries(ALIGNS).map(([key, label]) => (
            <Toolbar.Button key={key} aria-pressed={al === key} style={{ aspectRatio: 'auto', padding: '0 12px', ...(al === key ? PRESSED : null) }} onClick={() => sel.edit({ align: key })}>{tr(label)}</Toolbar.Button>
          ))}
          <Separator />
          {Object.keys(VALIGNS).map((key) => (
            <Toolbar.Button key={key} aria-pressed={va === key} style={{ aspectRatio: 'auto', padding: '0 12px', ...(va === key ? PRESSED : null) }} onClick={() => sel.edit({ valign: key })}>{tr(key[0].toUpperCase() + key.slice(1))}</Toolbar.Button>
          ))}
        </Toolbar.Bar>
      )}
      {moving && can.align && (
        <Toolbar.Bar panel="font" aria-label={tr('Font options')}>
          {Object.keys(FONTS).map((key) => (
            <Toolbar.Button key={key} aria-pressed={(it.font ?? 'Default') === key} style={{ aspectRatio: 'auto', padding: '0 12px', fontFamily: FONTS[key], ...((it.font ?? 'Default') === key ? PRESSED : null) }} onClick={() => sel.edit({ font: key })}>{tr(key)}</Toolbar.Button>
          ))}
          <Separator />
          {SIZES.map((n) => (
            <Toolbar.Button key={n} aria-label={`${n}px`} title={`${n}px`} aria-pressed={(it.size ?? 18) === n} style={{ aspectRatio: 'auto', padding: '0 12px', ...((it.size ?? 18) === n ? PRESSED : null) }} onClick={() => sel.edit({ size: n })}>{n}</Toolbar.Button>
          ))}
        </Toolbar.Bar>
      )}
      {can.shape && (
        <Toolbar.Bar panel={moving ? 'shape' : undefined} aria-label={tr('Shape options')}>
          {Object.entries(SHAPES).map(([key, label]) => (
            <Toolbar.Button key={key} aria-pressed={sk === key} style={{ aspectRatio: 'auto', padding: '0 12px', ...(sk === key ? PRESSED : null) }} onClick={() => setSk(key)}>{tr(label)}</Toolbar.Button>
          ))}
        </Toolbar.Bar>
      )}
      {can.shape && sk !== 'circle' && (
        <Toolbar.Bar panel="radius" aria-label={tr('Border radius options')}>
          {RADII.map((r) => (
            <Toolbar.Button key={r} aria-pressed={rad === r} style={{ aspectRatio: 'auto', padding: '0 12px', ...(rad === r ? PRESSED : null) }} onClick={() => setRad(r)}>{r}px</Toolbar.Button>
          ))}
        </Toolbar.Bar>
      )}
      {moving && can.shape && (
        <Toolbar.Bar panel="fill" aria-label={tr('Background color options')}>
          <Toolbar.Button aria-pressed={!it.fill} style={{ aspectRatio: 'auto', padding: '0 12px', ...(!it.fill ? PRESSED : null) }} onClick={() => sel.edit({ fill: undefined })}>{tr('None')}</Toolbar.Button>
          {Object.entries(COLORS).map(([c, label]) => (
            <Toolbar.Button key={c} aria-label={tr(label)} title={tr(label)} aria-pressed={it.fill === c} style={it.fill === c ? PRESSED : undefined} onClick={() => sel.edit({ fill: c })}>
              <span className="gr-toolbar__swatch" style={{ '--gr-toolbar-swatch': c }} />
            </Toolbar.Button>
          ))}
        </Toolbar.Bar>
      )}
      {moving && can.shape && (
        <Toolbar.Bar panel="tcolor" aria-label={tr('Text color options')}>
          {Object.entries(COLORS).map(([c, label]) => (
            <Toolbar.Button key={c} aria-label={tr(label)} title={tr(label)} aria-pressed={(it.textColor ?? 'currentColor') === c} style={(it.textColor ?? 'currentColor') === c ? PRESSED : undefined} onClick={() => sel.edit({ textColor: c === 'currentColor' ? undefined : c })}>
              <span className="gr-toolbar__swatch" style={{ '--gr-toolbar-swatch': c }} />
            </Toolbar.Button>
          ))}
        </Toolbar.Bar>
      )}
      {can.arrow && (
        <Toolbar.Bar panel="arrow" aria-label={tr('Arrowhead options')}>
          {Object.entries(ARROWS).map(([key, label]) => (
            <Toolbar.Button key={key} aria-pressed={ak === key} style={{ aspectRatio: 'auto', padding: '0 12px', ...(ak === key ? PRESSED : null) }} onClick={() => setAk(key)}>{tr(label)}</Toolbar.Button>
          ))}
        </Toolbar.Bar>
      )}
      {can.color && (
        <Toolbar.Bar panel="color" aria-label={tr('Stroke color options')}>
          {Object.entries(COLORS).map(([c, label]) => (
            <Toolbar.Button key={c} aria-label={tr(label)} title={tr(label)} aria-pressed={color === c} style={color === c ? PRESSED : undefined} onClick={() => setColor(c)}>
              <span className="gr-toolbar__swatch" style={{ '--gr-toolbar-swatch': c }} />
            </Toolbar.Button>
          ))}
        </Toolbar.Bar>
      )}
    </Toolbar>
  )
}

export default function NoteEditor({ initial, binderId, onBack }) {
  const [title, setTitle] = useState(initial.title ?? '')
  const [editingName, setEditingName] = useState(!initial.title)
  const [items, setItems] = useState(initial.items ?? []) // summary: [{ title, pages: [page] }]
  const [newItem, setNewItem] = useState('')
  const [adding, setAdding] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [tool, setTool] = useState('draw')
  const [view, setView] = useState(null) // null = summary, else { i: item, p: page }
  const [status, setStatus] = useState('')
  const [smooth, setSmooth] = useState('smooth')
  const [weight, setWeight] = useState(3)
  const [dash, setDash] = useState('solid')
  const [rubSize, setRubSize] = useState(10)
  const [stickerType, setStickerType] = useState('markdown')
  const [radius, setRadius] = useState(0)
  const [grid, setGrid] = useState(false)
  const [shapeKind, setShapeKind] = useState('rectangle')
  const [arrowKind, setArrowKind] = useState('none')
  const [color, setColor] = useState('currentColor')
  const [sel, setSel] = useState(null) // element selected with the move tool, reported by Page

  const item = view && items[view.i]
  const addItem = (e) => {
    e.preventDefault()
    if (!newItem.trim()) return
    setItems([...items, { title: newItem.trim(), pages: [newPage()] }])
    setNewItem('')
    setAdding(false)
  }
  const cancelAdd = () => {
    setNewItem('')
    setAdding(false)
  }
  const addPage = (i) => {
    setItems(items.map((it, n) => (n === i ? { ...it, pages: [...it.pages, newPage()] } : it)))
    setView({ i, p: items[i].pages.length })
  }
  const removePage = () => {
    setItems(items.map((it, i) => (i !== view.i ? it : { ...it, pages: it.pages.filter((_, p) => p !== view.p) })))
    setView({ ...view, p: Math.max(0, view.p - (view.p === item.pages.length - 1 ? 1 : 0)) })
  }
  const renameItem = (t) => setItems(items.map((it, i) => (i === view.i ? { ...it, title: t } : it)))
  const setPage = (page) =>
    setItems(items.map((it, i) => (i !== view.i ? it : { ...it, pages: it.pages.map((pg, p) => (p === view.p ? page : pg)) })))

  const history = useHistory(item?.pages[view.p], setPage, view && `${view.i}-${view.p}`)

  // Autosave: debounce edits, serialize requests (so a first POST finishes before the next PUT), flush on leave.
  const idRef = useRef(initial.id ?? null)
  const lastSaved = useRef(JSON.stringify([title, items]))
  const latest = useRef()
  latest.current = [title, items]
  const queue = useRef(Promise.resolve())
  const persist = () => {
    const snap = JSON.stringify(latest.current)
    if (snap === lastSaved.current || !latest.current[0].trim()) return
    lastSaved.current = snap
    queue.current = queue.current.then(async () => {
      setStatus(tr('Saving…'))
      try {
        const res = await fetch(idRef.current ? `/api/notes/${idRef.current}` : '/api/notes', {
          method: idRef.current ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ binderId, title: latest.current[0], content: { items: latest.current[1] } }),
          signal: AbortSignal.timeout(8000),
        })
        if (!res.ok) throw new Error(res.status)
        idRef.current = (await res.json()).id
        setStatus(tr('Saved.'))
      } catch {
        lastSaved.current = '' // retry on next change
        setStatus(tr('Could not save.'))
      }
    })
  }
  useEffect(() => {
    const t = setTimeout(persist, 800)
    return () => clearTimeout(t)
  }, [title, items])
  useEffect(() => persist, [])

    // Name shows as plain text; click to edit as an underlined field, blur with a value to go back.
  const nameStyle = { display: 'block', width: '100%', margin: '16px 0', padding: '4px 0', font: 'inherit', fontSize: '1.25em', fontWeight: 600, color: 'inherit', background: 'transparent', border: 0, textAlign: 'left' }
  const nameField = editingName ? (
    <input
      autoFocus
      aria-label={tr('Subject name')}
      placeholder={tr('Subject name')}
      value={title}
      maxLength={200}
      onChange={(e) => setTitle(e.target.value)}
      onBlur={() => title.trim() && setEditingName(false)}
      onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
      style={{ ...nameStyle, borderBottom: '2px solid currentColor', outline: 'none' }}
    />
  ) : (
    <button type="button" title={tr('Click to rename')} onClick={() => setEditingName(true)} style={{ ...nameStyle, width: 'fit-content', cursor: 'text' }}>
      {title}
    </button>
  )

  const crumbs = (
    <Breadcrumb aria-label="Breadcrumb" style={item ? { position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)' } : { marginBottom: 16 }}>
        <Breadcrumb.List>
          <Breadcrumb.Item>
            <Breadcrumb.Link as="button" type="button" onClick={onBack}>{tr('Subjects')}</Breadcrumb.Link>
          </Breadcrumb.Item>
          <Breadcrumb.Item>
            {item ? (
              <Breadcrumb.Link as="button" type="button" onClick={() => setView(null)}>{title || tr('New subject')}</Breadcrumb.Link>
            ) : (
              <Breadcrumb.Link aria-current="page">{title || tr('New subject')}</Breadcrumb.Link>
            )}
          </Breadcrumb.Item>
          {item && (
            <Breadcrumb.Item>
              <Breadcrumb.Link aria-current="page">{item.title}</Breadcrumb.Link>
            </Breadcrumb.Item>
          )}
        </Breadcrumb.List>
      </Breadcrumb>
  )

  return (
    <div className={item ? 'over' : undefined} style={{ paddingBottom: 72 }}>
      {!item && crumbs}
      {item && (
        <div style={{ display: 'flex', position: 'relative', gap: 24, alignItems: 'center', marginBottom: 16, width: '100cqw', marginInline: 'calc(50% - 50cqw)', paddingInline: 16, boxSizing: 'border-box' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 0, flex: '0 0 360px', textAlign: 'left', lineHeight: 1, fontSize: '0.75em' }}>
          {tr('Item Name')}
          {/* Uncontrolled so a blank value can be rejected on blur; key resets it to the saved title. */}
          <input
            key={item.title}
            aria-label={tr('Item name')}
            defaultValue={item.title}
            maxLength={200}
            onBlur={(e) => e.target.value.trim() ? renameItem(e.target.value.trim()) : (e.target.value = item.title)}
            onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
            style={{ margin: 0, padding: '0 0 4px', font: 'inherit', lineHeight: 1.1, fontSize: '1.5em', fontWeight: 700, color: 'inherit', background: 'transparent', border: 0, borderBottom: '2px solid transparent', width: '100%' }}
            onFocus={(e) => (e.target.style.borderBottomColor = 'currentColor')}
            onBlurCapture={(e) => (e.target.style.borderBottomColor = 'transparent')}
          />
        </label>
        {crumbs}
        </div>
      )}
      {item && <Tools {...{ sel, radius, setRadius, tool, setTool, smooth, setSmooth, weight, setWeight, dash, setDash, stickerType, setStickerType, rubSize, setRubSize, shapeKind, setShapeKind, arrowKind, setArrowKind, color, setColor, grid, setGrid, history, onClear: () => history.change(newPage()) }} />}
      {!item && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Toolbar>
              {/* no tools here, so the bar is only given the height it has on the editor pages */}
              <Toolbar.Bar aria-label={tr('Drawing toolbar')} style={{ boxSizing: 'border-box', minHeight: 'calc(34px + 2 * var(--gr-border-width))' }} />
            </Toolbar>
          </div>
          <ExportMenu name={title || tr('New subject')} disabled={!items.length} sheets={items.flatMap((it) => it.pages.map((page, p) => ({ heading: `${it.title} — ${tr('Page')} ${p + 1} / ${it.pages.length}`, page })))} />
          {/* height = the toolbar bar's: 18px icon + 2x4px button padding + 2x4px bar padding + borders */}
          <Button onClick={() => setAdding(true)} style={{ boxSizing: 'border-box', height: 'calc(34px + 2 * var(--gr-border-width))', paddingBlock: 0, paddingInline: 12, fontSize: '0.8125rem' }}>{tr('Add item')}</Button>
        </div>
      )}
      {adding && (
        <dialog ref={(d) => d && !d.open && d.showModal()} aria-labelledby="item-info-title" onClose={cancelAdd} style={{ position: 'fixed', inset: 0, margin: 'auto', minWidth: 320, padding: 24, border: '1px solid var(--gr-color-border-default)', borderRadius: 'var(--gr-radius-surface)', background: 'var(--gr-color-background-default, Canvas)', color: 'inherit' }}>
          <form onSubmit={addItem} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 id="item-info-title" style={{ margin: 0 }}>{tr('Item information')}</h2>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {tr('Item Name')}
              <TextField autoFocus value={newItem} onChange={(e) => setNewItem(e.target.value)} />
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button type="button" variant="secondary" onClick={cancelAdd}>{tr('Cancel')}</Button>
              <Button type="submit">{tr('Save')}</Button>
            </div>
          </form>
        </dialog>
      )}

      {!item ? (
        <section aria-label={tr('Contents')}>
          <h2 style={{ margin: '12px 0 0' }}>{tr('Contents')}</h2>
          {nameField}
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {items.map((it, i) => (
              <li key={i} style={{ display: 'flex', gap: 8, alignItems: 'baseline', marginBottom: 8 }}>
                <a href="#" onClick={(e) => { e.preventDefault(); setView({ i, p: 0 }) }}>{it.title}</a>
                {/* dotted leader, like a book's table of contents */}
                <span aria-hidden="true" style={{ flex: 1, borderBottom: '2px dotted currentColor', opacity: 0.4 }} />
                <span>{it.pages.length} {tr(it.pages.length === 1 ? 'page' : 'pages')}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section aria-label={item.title}>
          <Page key={`${view.i}-${view.p}`} radius={radius} onSelect={setSel} onTool={setTool} smooth={smooth} weight={weight} dash={dash} stickerType={stickerType} rubSize={rubSize} shapeKind={shapeKind} arrowKind={arrowKind} color={color} tool={tool} grid={grid} zoom={zoom} page={item.pages[view.p]} onChange={history.change} />
          <Pagination aria-label={tr('Pagination')} style={{ position: 'fixed', left: 0, right: 0, bottom: 110, display: 'flex', justifyContent: 'center' }}>
            {/* Floats over the canvas, so it needs its own fill. */}
            <Pagination.List style={{ background: 'var(--gr-color-surface-sunken)', borderRadius: 8, padding: 4 }}>
              <Pagination.Item>
                <Pagination.Link as="button" type="button" aria-label={tr('Previous page')} aria-disabled={view.p === 0} disabled={view.p === 0} onClick={() => setView({ ...view, p: view.p - 1 })}>{tr('Previous')}</Pagination.Link>
              </Pagination.Item>
              <Pagination.Item>
                <Pagination.Link as="span" aria-current="page">{tr('Page')} {view.p + 1} / {item.pages.length}</Pagination.Link>
              </Pagination.Item>
              <Pagination.Item>
                {/* On the last page, Next adds a new page instead of moving. */}
                <Pagination.Link
                  as="button"
                  type="button"
                  aria-label={view.p === item.pages.length - 1 ? tr('Add page') : tr('Next page')}
                  onClick={() => (view.p === item.pages.length - 1 ? addPage(view.i) : setView({ ...view, p: view.p + 1 }))}
                >{tr('Next')}</Pagination.Link>
              </Pagination.Item>
              {item.pages.length >= 2 && (
                <Pagination.Item>
                  <Button variant="secondary" aria-label={tr('Remove current page')} onClick={removePage}>{tr('Remove page')}</Button>
                </Pagination.Item>
              )}
              <ZoomItems zoom={zoom} setZoom={setZoom} />
            </Pagination.List>
          </Pagination>
        </section>
      )}

      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 49, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 16, padding: '12px 16px', pointerEvents: 'none' }}>
        <span role="status">{status}</span>
      </div>
    </div>
  )
}

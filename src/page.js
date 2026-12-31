// The editor's pure page logic: no React and no DOM, so it can be tested with node alone.
import { letGo, shiftFree } from './links.js'

export const newPage = () => ({ strokes: [], texts: [], links: [], shapes: [], stickers: [], paths: [] })
// Ids of what moves with an item: itself, and for a link everything at its joined ends, links included.
export const ends = (page, id) => { const l = page.links.find((k) => k.id === id); return l ? [id, ...[l.from, l.to].filter(Boolean).flatMap((i) => ends(page, i))] : [id] }
// Ids of links that end on a removed id, or on a link removed with it.
export const dangling = (links, gone) => {
  const ids = new Set(gone)
  for (let n = -1; n !== ids.size;) { n = ids.size; links.forEach((l) => (ids.has(l.from) || ids.has(l.to)) && ids.add(l.id)) }
  return ids
}
// Page with the item being dragged shifted by d. A link dragged by itself (at: how it was drawn) comes off the items it joined.
export const moved = (page, { kind, key, ids: all, at: drawn, d: [dx, dy] }) => {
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
// Page with an item stretched from bounds b to bounds n (strokes are scaled point by point).
export const resized = (page, { kind, key, b, n }) => {
  const list = `${kind}s`, sx = n.w / (b.w || 1), sy = n.h / (b.h || 1)
  return { ...page, [list]: page[list].map((it, i) => i !== key ? it : kind === 'stroke' ? { ...it, pts: it.pts.map(([x, y]) => [n.x + (x - b.x) * sx, n.y + (y - b.y) * sy]) } : kind === 'path' ? { ...it, pts: it.pts.map((q) => ({ ...q, p: [n.x + (q.p[0] - b.x) * sx, n.y + (q.p[1] - b.y) * sy], ...(q.h && { h: [q.h[0] * sx, q.h[1] * sy] }) })) } : { ...it, ...n, ...(kind === 'text' && n !== b && { wrap: n.w }) }) }
}
// Every page is read through this: gives all items an id (links refer to them), turns legacy strokes (bare point lists), legacy
// baseline texts and legacy mind-map nodes into the current shapes. Returns the same object when nothing needed fixing.
export const norm = (page) => {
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
export const rub = (page, [px, py], links, RUB) => {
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
export const bounds = (it, kind) => {
  if (kind !== 'stroke' && kind !== 'path') return { x: it.x, y: it.y, w: it.w, h: it.h }
  const ps = kind === 'path' ? it.pts.map((q) => q.p) : it.pts // shortcut: a path's box is its anchors', not its curve's; fine until curves bulge far past them
  const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1])
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
}
// Normalised bounding box of a shape dragged from one corner to the opposite one.
export const box = ({ from: [x1, y1], to: [x2, y2] }, kind, color, r, dash) => ({ kind, color, r, dash, x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) })
// Page with the paths ps merged into the first one (see subs).
export const join = (page, ps) => ({ ...page, paths: page.paths.filter((pa) => !ps.slice(1).includes(pa)).map((pa) => (pa === ps[0] ? { ...pa, pts: [...pa.pts, ...ps.slice(1).flatMap((b) => b.pts.map((q, k) => (k ? q : { ...q, m: true, c: b.closed })))] } : pa)) })
export const uid = () => Math.random().toString(36).slice(2)
// Copy of a shape or text for Tab: no text, placed to its right at the first row (same row, then below, above, ...) that none of `others` occupies.
export const branch = (others, sh) => {
  const { text, ...rest } = sh, hit = (y) => others.some((o) => o.x < sh.x + sh.w * 2 + 60 && o.x + o.w > sh.x + sh.w + 60 && o.y < y + sh.h && o.y + o.h > y)
  let k = 0, y = sh.y
  while (hit(y)) { k++; y = sh.y + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (sh.h + 30) }
  return { ...rest, id: uid(), x: sh.x + sh.w + 60, y }
}
// Vector path: anchors { p: [x, y], h?: [dx, dy] }; h is the out handle and its mirror the in handle (no h = corner).
const ctl = (a, b) => [a.p, a.h ? [a.p[0] + a.h[0], a.p[1] + a.h[1]] : a.p, b.h ? [b.p[0] - b.h[0], b.p[1] - b.h[1]] : b.p, b.p]
// A straight line is a path of two corner anchors, so it is styled, linked and edited like any path.
export const segment = ({ from, to }) => ({ pts: [{ p: from }, { p: to }], closed: false })
export const isLine = (pa) => pa.pts.length === 2 && !pa.pts.some((q) => q.h)
// A merged path holds several subpaths: an anchor with m: true starts a new one, and its c says whether that subpath is closed.
const subs = ({ pts, closed }) => pts.reduce((o, q, i) => (!i || q.m ? o.push({ at: i, pts: [q], closed: i ? q.c : closed }) : o.at(-1).pts.push(q), o), [])
const segs = (path) => subs(path).flatMap(({ at, pts, closed }) => pts.map((a, k) => [a, pts[k + 1] ?? (closed ? pts[0] : null), at + k + 1]).filter(([, b]) => b)) // [from, to, index a new anchor between them takes]
export const pathD = (path) => subs(path).map((sp) => `M${sp.pts[0].p}` + segs({ pts: sp.pts, closed: sp.closed }).map(([a, b]) => `C${ctl(a, b).slice(1)}`).join('') + (sp.closed ? 'Z' : '')).join('')
const bez = ([a, b, c, d], t) => [0, 1].map((k) => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * d[k])
// Where to insert a new anchor so it lands on the path nearest to q: { i: index it takes, p }.
export const nearest = (path, q) => {
  let best = { d: Infinity }
  segs(path).forEach(([a, b, j]) => { for (let n = 0; n <= 20; n++) { const p = bez(ctl(a, b), n / 20), d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best.d) best = { d, i: j, p: p.map(Math.round) } } })
  return best
}
const LAMBDA = 0.5
const MU = -0.53 // slightly stronger than LAMBDA so the inflate step cancels the shrink
const step = (pts, f) => pts.map((p, i) => (i === 0 || i === pts.length - 1 ? p : [0, 1].map((k) => p[k] + f * ((pts[i - 1][k] + pts[i + 1][k]) / 2 - p[k]))))
export const shape = (stroke, { passes }) => {
  let pts = stroke
  if (stroke.length > 2) for (let n = 0; n < passes; n++) pts = step(step(pts, LAMBDA), MU)
  return pts
}

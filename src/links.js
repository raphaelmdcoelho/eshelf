// Geometry of a link: which side of each item it touches, its curve and its arrowheads.
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] // outward normals
const HEAD = 16 // arrowhead length, and width of its base
const ROOM = 24 // below this, facing sides are too close for a readable curve

// The middle of each side of box b.
export const middles = (b) => SIDES.map(([x, y]) => [b.x + (x + 1) / 2 * b.w, b.y + (y + 1) / 2 * b.h])
// Where a pointer position lands on the border of box b, as fractions [u, v] of its width and height (a link's fixed end).
// Within `near` of the middle of a side it sticks to it, so an end can be lined up exactly; a short side gives up less of itself.
export const snap = (b, [px, py], near = 0) => {
  const x = Math.min(Math.max(px, b.x), b.x + b.w), y = Math.min(Math.max(py, b.y), b.y + b.h)
  const m = [x - b.x, b.x + b.w - x, y - b.y, b.y + b.h - y]
  const k = m.indexOf(Math.min(...m)), X = k === 0 ? b.x : k === 1 ? b.x + b.w : x, Y = k === 2 ? b.y : k === 3 ? b.y + b.h : y
  const uv = [b.w ? (X - b.x) / b.w : .5, b.h ? (Y - b.y) / b.h : .5]
  const along = k < 2 ? 1 : 0, len = along ? b.h : b.w // the axis the side runs along
  if (Math.abs(uv[along] - .5) * len <= Math.min(near, len / 4)) uv[along] = .5
  return uv
}

// Where a link may touch box b, as { p, n }: the middle of each side, or only the user's own anchor [u, v] when there is one.
const spots = (b, a) => {
  const at = ([u, v]) => [b.x + u * b.w, b.y + v * b.h]
  const on = (k, size, dir) => !size || Math.abs(k - (dir + 1) / 2) < 1e-6 // a flat item (a straight stroke) has both its sides in one place
  if (a) return SIDES.filter(([x, y]) => (x ? on(a[0], b.w, x) : on(a[1], b.h, y))).map((n) => ({ p: at(a), n }))
  return SIDES.map((n) => ({ p: at([(n[0] + 1) / 2, (n[1] + 1) / 2]), n }))
}
// How far q is in front of the side that s is on; negative when it is behind it, so the link would cross the item.
const ahead = (s, q) => (q[0] - s.p[0]) * s.n[0] + (q[1] - s.p[1]) * s.n[1]

const best = (from, to) => {
  let top = null
  for (const s of from) for (const t of to) {
    const room = Math.min(ahead(s, t.p), ahead(t, s.p))
    const facing = s.n[0] === -t.n[0] && s.n[1] === -t.n[1] && room >= ROOM
    if (!top || (facing === top.facing ? room > top.room : facing)) top = { s, t, room, facing }
  }
  return top
}

// The two ends of a link between boxes a and b. An anchor set by the user is kept only while the link can leave from it without crossing an item.
export const route = (a, b, { fa, ta } = {}) => {
  const A = spots(a), B = spots(b), FA = spots(a, fa), TA = spots(b, ta)
  const both = best(FA, TA)
  if (both?.room > 0) return both
  const one = [best(FA, B), best(A, TA)].filter((r) => r?.room > 0).sort((x, y) => y.room - x.room)[0]
  return one ?? best(A, B)
}

// An end of a link is joined to an item (its id, and maybe an anchor) or free (a point on the canvas): the fields that hold each.
const ENDS = { fa: ['from', 'fp'], ta: ['to', 'tp'] }
const dot = ([x, y]) => ({ x, y, w: 0, h: 0 })
export const itemOf = (l, end) => l[ENDS[end][0]]
export const freeAt = (l, end) => l[ENDS[end][1]]
export const isFree = (l) => !!(l.fp || l.tp) // at least one end is
// `sides` (the sides a link had when it was dragged off whole) only holds until an end is moved.
export const joinEnd = (l, end, id, a) => ({ ...l, [ENDS[end][0]]: id, [end]: a, [ENDS[end][1]]: undefined, sides: undefined })
export const freeEnd = (l, end, p) => ({ ...l, [ENDS[end][0]]: undefined, [end]: undefined, [ENDS[end][1]]: p, sides: undefined })
// Link l, drawn as { s, t }, let go at both ends and shifted by d: it keeps its place and its curve.
export const letGo = (l, { s, t }, [dx, dy]) => {
  const at = ({ p }) => [p[0] + dx, p[1] + dy]
  return { ...freeEnd(freeEnd(l, 'fa', at(s)), 'ta', at(t)), sides: [s.n, t.n] }
}
// The free ends of a link shifted by d.
export const shiftFree = (l, [dx, dy]) => {
  const at = (p) => p && [p[0] + dx, p[1] + dy]
  return isFree(l) ? { ...l, fp: at(l.fp), tp: at(l.tp) } : l
}
// The route of link l, given the box of an item by id; null when an item is missing.
export const routeOf = (l, boxOf) => {
  const a = l.fp ? dot(l.fp) : boxOf(l.from), b = l.tp ? dot(l.tp) : boxOf(l.to)
  if (!a || !b) return null
  if (!l.sides) return route(a, b, l)
  const s = { p: l.fp, n: l.sides[0] }, t = { p: l.tp, n: l.sides[1] }
  return { s, t, room: Math.min(ahead(s, t.p), ahead(t, s.p)) }
}

// { d, heads, mid }: the line, its arrowheads (triangles) and the middle of the line.
// The line stops at the middle of an arrowhead's base and is square to it. It stays in front of both sides, so it crosses neither item.
export const drawLink = ({ s, t, room }, arrow) => {
  const size = Math.max(5, Math.min(HEAD, room / 3)) // items close together get smaller heads
  const go = ({ p, n }, k) => [p[0] + n[0] * k, p[1] + n[1] * k]
  const has = [arrow === 'start' || arrow === 'both', arrow === 'end' || arrow === 'both']
  const [a, b] = [s, t].map((e, i) => ({ p: go(e, has[i] ? size : 0), n: e.n }))
  const c1 = go(a, Math.max(0, ahead(a, b.p)) / 2), c2 = go(b, Math.max(0, ahead(b, a.p)) / 2)
  const [m0, m1] = [s, t].map((e, i) => go(e, has[i] ? size / 2 : 0)) // the line runs a little into the head, so no seam shows
  const heads = [s, t].filter((_, i) => has[i]).map((e) => {
    const [x, y] = go(e, size), [nx, ny] = e.n, h = size / 2
    return `M${e.p.join(' ')}L${x - ny * h} ${y + nx * h}L${x + ny * h} ${y - nx * h}z`
  })
  return {
    d: `M${m0.join(' ')}L${a.p.join(' ')}C${c1.join(' ')} ${c2.join(' ')} ${b.p.join(' ')}L${m1.join(' ')}`,
    heads,
    mid: [0, 1].map((i) => (a.p[i] + 3 * c1[i] + 3 * c2[i] + b.p[i]) / 8),
  }
}

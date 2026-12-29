// Geometry of a link: which side of each item it touches, its curve and its arrowheads.
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] // outward normals
const HEAD = 16 // arrowhead length, and width of its base
const ROOM = 24 // below this, facing sides are too close for a readable curve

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

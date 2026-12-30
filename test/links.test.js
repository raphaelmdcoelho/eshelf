import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drawLink, freeEnd, joinEnd, letGo, middles, route, routeOf, shiftFree, snap } from '../src/links.js'

const nums = (d) => d.match(/-?\d+(\.\d+)?(e-?\d+)?/g).map(Number)
const still = { x: 0, y: 0, w: 160, h: 80 }
const around = [] // boxes all around `still`, none overlapping it
for (let x = -500; x <= 500; x += 20) for (let y = -400; y <= 400; y += 20) {
  const b = { x, y, w: 120, h: 100 }
  if (x >= 170 || x + b.w <= -10 || y >= 90 || y + b.h <= -10) around.push(b)
}
const inside = (b, [x, y]) => x > b.x + 1e-6 && x < b.x + b.w - 1e-6 && y > b.y + 1e-6 && y < b.y + b.h - 1e-6

test('the line meets each arrowhead at the middle of its base, square to it', () => {
  for (const b of around) {
    const { d, heads } = drawLink(route(still, b), 'both')
    const v = nums(d), ends = [[v.slice(2, 4), v.slice(0, 2)], [v.slice(8, 10), v.slice(10, 12)]]
    heads.forEach((h, i) => {
      const [, , x1, y1, x2, y2] = nums(h), [p, q] = ends[i]
      assert.deepEqual(p, [(x1 + x2) / 2, (y1 + y2) / 2])
      assert.ok(Math.abs((q[0] - p[0]) * (x2 - x1) + (q[1] - p[1]) * (y2 - y1)) < 1e-6)
    })
  }
})

test('the line crosses neither item wherever it moves, even with anchors the user set', () => {
  const anchors = [undefined, [0, .3], [1, .7], [.2, 0], [.8, 1], [0, 0], [1, 1], [.5, .5]]
  for (const b of around) for (const fa of anchors) for (const ta of anchors) {
    const v = nums(drawLink(route(still, b, { fa, ta }), 'both').d)
    const c = [2, 4, 6, 8].map((i) => v.slice(i, i + 2))
    for (let k = 0; k <= 1; k += .05) {
      const w = [(1 - k) ** 3, 3 * k * (1 - k) ** 2, 3 * k * k * (1 - k), k ** 3]
      const p = [0, 1].map((n) => c.reduce((sum, q, i) => sum + q[n] * w[i], 0))
      assert.ok(!inside(still, p) && !inside(b, p), JSON.stringify({ b, fa, ta, p }))
    }
  }
})

test('an anchor the user set is kept while its side faces the other item, and dropped otherwise', () => {
  const l = { fa: [1, .25] }
  assert.deepEqual(route(still, { x: 400, y: 0, w: 100, h: 80 }, l).s.p, [160, 20])
  assert.deepEqual(route(still, { x: -400, y: 0, w: 100, h: 80 }, l).s.p, [0, 40])
})

const boxes = { a: still, b: { x: 200, y: 60, w: 100, h: 80 }, c: { x: 0, y: 400, w: 50, h: 50 } }
const boxOf = (id) => boxes[id]
const link = { id: 'l', from: 'a', to: 'b', arrow: 'end' }

test('a freed end stays at its point, without its item, and can join another one', () => {
  const l = freeEnd({ ...link, ta: [0, .5] }, 'ta', [400, 300])
  assert.deepEqual(routeOf(l, (id) => id === 'a' && still).t.p, [400, 300])
  assert.deepEqual(JSON.parse(JSON.stringify(l)), { id: 'l', from: 'a', arrow: 'end', tp: [400, 300] })
  assert.deepEqual(JSON.parse(JSON.stringify(joinEnd(l, 'ta', 'c', [.5, 0]))), { id: 'l', from: 'a', arrow: 'end', to: 'c', ta: [.5, 0] })
  assert.equal(routeOf(link, (id) => id === 'a' && still), null)
})

test('a link dragged off both items keeps its curve', () => {
  const r = routeOf(link, boxOf), was = nums(drawLink(r, 'end').d)
  const l = JSON.parse(JSON.stringify(letGo(link, r, [30, 500])))
  assert.deepEqual(nums(drawLink(routeOf(l, () => null), 'end').d), was.map((v, i) => v + (i % 2 ? 500 : 30)))
  assert.deepEqual(shiftFree(l, [1, 2]).fp, [l.fp[0] + 1, l.fp[1] + 2])
})

test('an end sticks to the middle of a side only when it comes close, and is free everywhere else', () => {
  const b = { x: 0, y: 0, w: 160, h: 80 }
  assert.deepEqual(middles(b), [[160, 40], [0, 40], [80, 80], [80, 0]])
  assert.deepEqual(snap(b, [161, 44], 6), [1, .5])
  assert.deepEqual(snap(b, [75, -3], 6), [.5, 0])
  assert.deepEqual(snap(b, [160, 60], 6), [1, .75])
  assert.deepEqual(snap(b, [40, 80], 6), [.25, 1])
  assert.deepEqual(snap(b, [160, 44]), [1, .55]) // without a reach nothing sticks
  assert.deepEqual(snap({ x: 0, y: 0, w: 8, h: 8 }, [8, 7], 6), [1, .875]) // a tiny item keeps its free points
})

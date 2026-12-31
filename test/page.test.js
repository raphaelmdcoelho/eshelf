import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bounds, box, branch, dangling, ends, isLine, join, moved, nearest, newPage, norm, pathD, resized, rub, segment, shape } from '../src/page.js'

const page = (extra) => ({ ...newPage(), ...extra })
const rect = (id, x, y, w = 100, h = 50) => ({ id, x, y, w, h })
const stroke = (id, ...pts) => ({ id, pts })

test('a current page is read as it is', () => {
  const p = page({ strokes: [stroke('s', [0, 0])], texts: [{ ...rect('t', 0, 0), text: 'a' }] })
  assert.equal(norm(p), p)
})

test('a page saved in an old format keeps everything, in the current shapes', () => {
  const p = norm({
    strokes: [[[0, 0], [5, 5]], { pts: [[1, 1]], color: 'red' }],
    texts: [{ text: 'baseline', x: 10, y: 100 }],
    nodes: [{ id: 'n', text: 'idea', x: 200, y: 200 }],
    shapes: [{ x: 0, y: 0, w: 10, h: 10 }],
  })
  assert.deepEqual(p.strokes.map((s) => s.pts), [[[0, 0], [5, 5]], [[1, 1]]])
  assert.equal(p.strokes[1].color, 'red')
  const [text, node] = p.texts
  assert.deepEqual([text.text, text.x, text.y, text.w, text.h], ['baseline', 10, 76, 112, 32])
  assert.deepEqual(node, { id: 'n', text: 'idea', x: 160, y: 178, w: 80, h: 44 })
  assert.ok(!('nodes' in p))
  assert.deepEqual([p.links, p.paths, p.stickers], [[], [], []])
  const ids = [...p.strokes, ...p.texts, ...p.shapes].map((it) => it.id)
  assert.ok(ids.every(Boolean))
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(norm(p), p) // converting again changes nothing
})

test('removing an item takes every link that depends on it, links on links too', () => {
  const links = [{ id: 'ab', from: 'a', to: 'b' }, { id: 'on', from: 'c', to: 'ab' }, { id: 'cd', from: 'c', to: 'd' }]
  assert.deepEqual([...dangling(links, ['a'])].sort(), ['a', 'ab', 'on'])
  assert.deepEqual(ends({ links }, 'on').sort(), ['a', 'ab', 'b', 'c', 'on'])
})

test('rubbing the middle of a stroke splits it, and leaves other strokes alone', () => {
  const far = stroke('far', [0, 500], [100, 500])
  const p = rub(page({ strokes: [stroke('s', [0, 0], [100, 0]), far] }), [50, 0], [], 10)
  const [left, right, other] = p.strokes
  assert.equal(left.id, 's')
  assert.notEqual(right.id, 's')
  assert.ok(left.pts.every(([x]) => x < 40) && right.pts.every(([x]) => x > 60))
  assert.equal(other, far)
})

test('rubbing a whole stroke away takes its links with it', () => {
  const links = [{ id: 'l', from: 's', to: 'a' }, { id: 'keep', from: 'a', to: 'b' }]
  const p = rub(page({ strokes: [stroke('s', [0, 0], [4, 0])], links }), [2, 0], links, 10)
  assert.deepEqual(p.strokes, [])
  assert.deepEqual(p.links.map((l) => l.id), ['keep'])
})

test('dragging moves only the dragged item', () => {
  const p = page({ shapes: [rect('a', 0, 0), rect('b', 200, 0)] })
  assert.deepEqual(moved(p, { kind: 'shape', key: 0, d: [5, 7] }).shapes, [rect('a', 5, 7), rect('b', 200, 0)])
})

test('dragging a selection moves every kind of item in it', () => {
  const p = page({ strokes: [stroke('s', [0, 0])], texts: [rect('t', 0, 0)], stickers: [rect('k', 0, 0)], paths: [{ id: 'p', pts: [{ p: [0, 0] }] }] })
  const m = moved(p, { ids: ['s', 't', 'k', 'p'], d: [1, 2] })
  assert.deepEqual(m.strokes[0].pts, [[1, 2]])
  assert.deepEqual([m.texts[0], m.stickers[0]], [rect('t', 1, 2), rect('k', 1, 2)])
  assert.deepEqual(m.paths[0].pts, [{ p: [1, 2] }])
})

test('a click on a link does not pull it off its items', () => {
  const p = page({ links: [{ id: 'l', from: 'a', to: 'b' }] })
  assert.equal(moved(p, { key: 0, at: {}, d: [0, 0] }), p)
})

test('resizing scales points and handles, and sets a text\'s wrap width', () => {
  const b = { x: 0, y: 0, w: 10, h: 10 }, n = { x: 0, y: 0, w: 20, h: 30 }
  const p = page({ strokes: [stroke('s', [0, 0], [10, 10])], paths: [{ id: 'p', pts: [{ p: [10, 10], h: [1, 1] }] }], texts: [rect('t', 0, 0, 10, 10)] })
  assert.deepEqual(resized(p, { kind: 'stroke', key: 0, b, n }).strokes[0].pts, [[0, 0], [20, 30]])
  assert.deepEqual(resized(p, { kind: 'path', key: 0, b, n }).paths[0].pts, [{ p: [20, 30], h: [2, 3] }])
  assert.equal(resized(p, { kind: 'text', key: 0, b, n }).texts[0].wrap, 20)
})

test('bounds and boxes are normalised whatever the drag direction', () => {
  assert.deepEqual(bounds(stroke('s', [10, 20], [0, 5]), 'stroke'), { x: 0, y: 5, w: 10, h: 15 })
  const { x, y, w, h } = box({ from: [10, 20], to: [0, 5] }, 'circle')
  assert.deepEqual({ x, y, w, h }, { x: 0, y: 5, w: 10, h: 15 })
})

test('a Tab copy goes to the right, to a free row, without the text', () => {
  const a = { ...rect('a', 0, 0), text: 'hello', color: 'red' }
  const first = branch([a], a)
  assert.deepEqual([first.x, first.y, first.color, 'text' in first], [160, 0, 'red', false])
  const second = branch([a, first], a)
  assert.deepEqual([second.x, second.y], [160, 80])
  assert.equal(branch([a, first, second], a).y, -80)
})

test('a line becomes a path, and merged paths stay separate subpaths', () => {
  const a = { id: 'a', ...segment({ from: [0, 0], to: [10, 0] }) }
  const b = { id: 'b', ...segment({ from: [0, 9], to: [10, 9] }) }
  assert.ok(isLine(a))
  const [merged, ...rest] = join(page({ paths: [a, b] }), [a, b]).paths
  assert.equal(rest.length, 0)
  assert.equal(pathD(merged), 'M0,0C0,0,10,0,10,0M0,9C0,9,10,9,10,9')
})

test('a new anchor lands on the nearest point of the path, between its neighbours', () => {
  assert.deepEqual(nearest(segment({ from: [0, 0], to: [100, 0] }), [50, 8]), { d: 8, i: 1, p: [50, 0] })
})

test('smoothing keeps the ends and every point, and angular changes nothing', () => {
  const zigzag = [[0, 0], [10, 10], [20, 0], [30, 10], [40, 0]]
  assert.equal(shape(zigzag, { passes: 0 }), zigzag)
  const out = shape(zigzag, { passes: 8 })
  assert.equal(out.length, zigzag.length)
  assert.deepEqual([out[0], out.at(-1)], [zigzag[0], zigzag.at(-1)])
  assert.ok(out[1][1] < 10)
})

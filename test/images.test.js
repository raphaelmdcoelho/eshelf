import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer } from './server.js'

const { server, base, as } = await startServer()
after(() => server.close())
const alice = as('alice')
const png = Buffer.from('89504e470d0a1a0a', 'hex')

test('an uploaded image is read back, under the same name when sent twice', async () => {
  const first = await alice('POST', '/api/images', png, 'image/png')
  assert.equal(first.status, 201)
  assert.match(first.body.src, /^\/api\/images\/[a-f0-9]{40}\.png$/)
  assert.deepEqual((await alice('POST', '/api/images', png, 'image/png')).body, first.body)
  const read = await alice('GET', first.body.src)
  assert.deepEqual([read.status, read.type, read.body], [200, 'image/png', png])
  assert.equal((await fetch(base + first.body.src)).status, 401)
})

test('other file types, oversized images and unknown names are refused', async () => {
  assert.equal((await alice('POST', '/api/images', '<svg/>', 'image/svg+xml')).status, 415)
  // The server answers and drops the connection while the body is still arriving, so the client may only see the drop.
  const big = await alice('POST', '/api/images', Buffer.alloc(10e6 + 1), 'image/png').then((r) => r.status, () => 'dropped')
  assert.ok(big === 413 || big === 'dropped', String(big))
  assert.equal((await alice('GET', `/api/images/${'0'.repeat(40)}.png`)).status, 404)
  assert.equal((await alice('GET', '/api/images/..%2Feshelf.db')).status, 404)
})

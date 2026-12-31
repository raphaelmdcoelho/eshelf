import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, origin } from './server.js'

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
  assert.equal((await alice('GET', `/api/images/${'0'.repeat(40)}.png`)).status, 404)
  assert.equal((await alice('GET', '/api/images/..%2Feshelf.db')).status, 404)
})

test('an oversized image is answered with 413, however it is sent', async () => {
  const big = Buffer.alloc(16e6)
  // Sent whole (with a length), then as a stream (without one).
  for (const body of [big, new Blob([big]).stream()]) {
    const res = await fetch(base + '/api/images', { method: 'POST', duplex: 'half', headers: { cookie: alice.cookie, origin, 'content-type': 'image/png' }, body })
    assert.deepEqual([res.status, await res.json()], [413, { error: 'Image too large' }])
  }
})

test('a body far past the limit is cut off instead of read to the end', async () => {
  const status = await alice('POST', '/api/images', Buffer.alloc(40e6), 'image/png').then((r) => r.status, () => 'dropped')
  assert.equal(status, 'dropped')
})

test('an empty upload is refused rather than left waiting', { timeout: 3000 }, async () => {
  assert.equal((await alice('POST', '/api/images', Buffer.alloc(0), 'image/png')).status, 400)
})

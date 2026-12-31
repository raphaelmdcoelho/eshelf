import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer } from './server.js'

const { server, as } = await startServer()
after(() => server.close())

const content = { items: [] }
const newBinder = async (person) => (await person('POST', '/api/binders', { title: 'B', color: 'blue' })).body.id

test('posting a new note again with the same key updates it instead of adding another', async () => {
  const alice = as('alice')
  const binderId = await newBinder(alice)
  const note = { binderId, title: 'First', content, clientKey: 'key-0000-0001' }
  const first = await alice('POST', '/api/notes', note)
  const retry = await alice('POST', '/api/notes', { ...note, title: 'Edited since' })
  assert.equal(first.status, 201)
  assert.equal(retry.status, 200)
  assert.equal(retry.body.id, first.body.id)
  const list = (await alice('GET', `/api/notes?binder=${binderId}`)).body
  assert.deepEqual(list.map((n) => n.title), ['Edited since'])
})

test('a key belongs to its owner, and notes without one are all kept', async () => {
  const bob = as('bob')
  const carol = as('carol')
  const note = { title: 'N', content, clientKey: 'key-shared-0001' }
  const a = await bob('POST', '/api/notes', { ...note, binderId: await newBinder(bob) })
  const b = await carol('POST', '/api/notes', { ...note, binderId: await newBinder(carol) })
  assert.equal(b.status, 201)
  assert.notEqual(a.body.id, b.body.id)

  const binderId = await newBinder(bob)
  await bob('POST', '/api/notes', { binderId, title: 'N', content })
  await bob('POST', '/api/notes', { binderId, title: 'N', content })
  assert.equal((await bob('GET', `/api/notes?binder=${binderId}`)).body.length, 2)
  for (const clientKey of ['short', 'x'.repeat(65), 7]) assert.equal((await bob('POST', '/api/notes', { binderId, title: 'N', content, clientKey })).status, 400)
})

test('recolor and retag still work, and an oversized body is refused', async () => {
  const dan = as('dan')
  const binderId = await newBinder(dan)
  const { id } = (await dan('POST', '/api/notes', { binderId, title: 'N', content })).body
  assert.equal((await dan('PATCH', `/api/notes/${id}`, { color: 'red' })).status, 200)
  assert.equal((await dan('PATCH', `/api/notes/${id}`, { tags: ['a', 'a'] })).status, 200)
  assert.equal((await dan('PATCH', `/api/notes/${id}`, {})).status, 400)
  await assert.rejects(dan('PATCH', `/api/notes/${id}`, { color: 'blue', pad: 'x'.repeat(6e6) }))
  const [saved] = (await dan('GET', `/api/notes?binder=${binderId}`)).body
  assert.equal(saved.color, 'red')
  assert.deepEqual(saved.tags, ['a'])
})

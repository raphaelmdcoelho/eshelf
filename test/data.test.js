import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer } from './server.js'

const { server, as } = await startServer()
after(() => server.close())
const alice = as('alice')
const content = { items: [{ title: 'One', pages: [] }] }
const newBinder = async () => (await alice('POST', '/api/binders', { title: 'Binder', color: 'blue' })).body.id
const newNote = async (binderId) => (await alice('POST', '/api/notes', { title: 'Note', content, binderId })).body.id
const listed = async (binderId) => (await alice('GET', `/api/notes?binder=${binderId}`)).body

test('a saved note is read back with its changes', async () => {
  const id = await newNote(await newBinder())
  const changed = { items: [{ title: 'Two', pages: [{ strokes: [] }] }] }
  assert.equal((await alice('PUT', `/api/notes/${id}`, { title: '  Renamed  ', content: changed })).status, 200)
  assert.deepEqual((await alice('GET', `/api/notes/${id}`)).body, { id, title: 'Renamed', content: changed })
})

test('a saved page is read back with its changes', async () => {
  const id = (await alice('POST', '/api/pages', { title: 'Page' })).body.id
  assert.deepEqual((await alice('GET', `/api/pages/${id}`)).body.content, { strokes: [], texts: [] })
  assert.equal((await alice('PUT', `/api/pages/${id}`, { title: 'Renamed', content })).status, 200)
  assert.deepEqual((await alice('GET', `/api/pages/${id}`)).body, { id, title: 'Renamed', content })
  assert.equal((await alice('DELETE', `/api/pages/${id}`)).status, 200)
  assert.equal((await alice('GET', `/api/pages/${id}`)).status, 404)
})

test('an invalid save is refused and leaves the note as it was', async () => {
  const id = await newNote(await newBinder())
  for (const body of ['not json', { title: ' ', content }, { title: 'x'.repeat(201), content }, { title: 'No content' }]) {
    assert.equal((await alice('PUT', `/api/notes/${id}`, body)).status, 400)
  }
  assert.deepEqual((await alice('GET', `/api/notes/${id}`)).body, { id, title: 'Note', content })
})

test('color and tags change one at a time, and bad values are refused', async () => {
  const binder = await newBinder()
  const id = await newNote(binder)
  const patch = async (body) => (await alice('PATCH', `/api/notes/${id}`, body)).status
  assert.equal(await patch({ color: 'red' }), 200)
  assert.equal(await patch({ tags: ['a', 'b', 'a'] }), 200)
  for (const bad of [{}, { color: 'pink' }, { tags: 'a' }, { tags: [''] }, { tags: Array(11).fill('x') }, 'not json']) assert.equal(await patch(bad), 400)
  const [note] = await listed(binder)
  assert.deepEqual([note.color, note.tags], ['red', ['a', 'b']])
})

test('deleting a note leaves the others', async () => {
  const binder = await newBinder()
  const gone = await newNote(binder), kept = await newNote(binder)
  assert.equal((await alice('DELETE', `/api/notes/${gone}`)).status, 200)
  assert.deepEqual((await listed(binder)).map((n) => n.id), [kept])
})

test('a binder is renamed and recolored separately, and deleting it takes only its notes', async () => {
  const binder = await newBinder(), other = await newBinder()
  const gone = await newNote(binder), kept = await newNote(other)
  assert.equal((await alice('PATCH', `/api/binders/${binder}`, { title: 'Renamed' })).status, 200)
  assert.equal((await alice('PATCH', `/api/binders/${binder}`, { color: 'red' })).status, 200)
  for (const bad of [{}, { title: ' ' }, { color: 'pink' }]) assert.equal((await alice('PATCH', `/api/binders/${binder}`, bad)).status, 400)
  assert.deepEqual((await alice('GET', '/api/binders')).body.find((b) => b.id === binder), { id: binder, title: 'Renamed', color: 'red' })
  assert.equal((await alice('DELETE', `/api/binders/${binder}`)).status, 200)
  assert.equal((await alice('GET', `/api/notes/${gone}`)).status, 404)
  assert.equal((await alice('GET', `/api/notes/${kept}`)).status, 200)
})

test('a review marked done is counted in the activity of its month', async () => {
  const id = await newNote(await newBinder())
  assert.equal((await alice('POST', '/api/reviews', { target: 'note', targetId: id, dates: ['2026-03-05'] })).status, 201)
  const [review] = (await alice('GET', '/api/reviews')).body
  assert.equal((await alice('PATCH', `/api/reviews/${review.id}`, { done: 'yes' })).status, 400)
  assert.equal((await alice('PATCH', `/api/reviews/${review.id}`, { done: true })).status, 200)
  assert.deepEqual((await alice('GET', '/api/activity')).body.notesReviewed, [{ month: '2026-03', n: 1 }])
})

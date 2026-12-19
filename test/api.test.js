import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'

// One process per test file, so the module-level server can be pointed at a throwaway database through the environment.
const dbFile = join(mkdtempSync(join(tmpdir(), 'eshelf-')), 'eshelf.db')
Object.assign(process.env, { DB_FILE: dbFile, PORT: '0', OWNER_EMAIL: 'owner@example.com', PUBLIC_URL: 'https://shelf.example.com', OIDC_ISSUER: 'https://auth.example.com/oidc', OIDC_CLIENT_ID: 'eshelf-id', OIDC_CLIENT_SECRET: 'eshelf-secret' })
const { server, auth } = await import('../server/index.js')
if (!server.listening) await once(server, 'listening')
after(() => server.close())
const base = `http://127.0.0.1:${server.address().port}`

const person = (sub, email = `${sub}@example.com`) => auth.signIn({ sub, email, name: sub })
// A client that sends a person's cookie, and the matching Origin on writes like the browser does.
const as = (token) => async (method, path, body) => {
  const res = await fetch(base + path, {
    method,
    headers: { cookie: `eshelf_session=${token}`, origin: 'https://shelf.example.com', ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body && JSON.stringify(body),
  })
  return { status: res.status, body: await res.json().catch(() => null) }
}
const content = { strokes: [], texts: [] }

test('without a session every route answers 401', async () => {
  for (const path of ['/api/binders', '/api/notes', '/api/pages', '/api/reviews', '/api/routines', '/api/activity']) {
    assert.equal((await fetch(base + path)).status, 401, path)
  }
  assert.equal((await fetch(base + '/api/binders', { headers: { cookie: 'eshelf_session=forged' } })).status, 401)
})

test('people only see and change what they own', async () => {
  const alice = as(person('alice'))
  const bob = as(person('bob'))

  const binderId = (await alice('POST', '/api/binders', { title: 'Alice binder', color: 'blue' })).body.id
  const noteId = (await alice('POST', '/api/notes', { title: 'Secret', content, binderId })).body.id
  const pageId = (await alice('POST', '/api/pages', { title: 'Alice page' })).body.id
  await alice('POST', '/api/reviews', { target: 'note', targetId: noteId, dates: ['2026-01-01'] })
  const routineId = (await alice('POST', '/api/routines', { title: 'Weekly', everyDays: 7, times: 3 })).body.id
  assert.equal((await alice('GET', '/api/binders')).body.length, 1)
  const reviewId = (await alice('GET', '/api/reviews')).body[0].id

  // Bob sees nothing of Alice's.
  for (const path of ['/api/binders', '/api/notes', '/api/pages', '/api/reviews', '/api/routines', `/api/notes?binder=${binderId}`]) {
    assert.deepEqual((await bob('GET', path)).body, [], path)
  }
  assert.deepEqual((await bob('GET', '/api/activity')).body, { binders: [], notes: [], pages: [], notesReviewed: [], pagesReviewed: [] })
  assert.equal((await bob('GET', `/api/notes/${noteId}`)).status, 404)
  assert.equal((await bob('GET', `/api/pages/${pageId}`)).status, 404)

  // ...and cannot change them or build on them.
  assert.equal((await bob('PUT', `/api/notes/${noteId}`, { title: 'Hacked', content })).status, 404)
  assert.equal((await bob('PATCH', `/api/notes/${noteId}`, { color: 'red' })).status, 404)
  assert.equal((await bob('PATCH', `/api/notes/${noteId}`, { tags: ['x'] })).status, 404)
  assert.equal((await bob('DELETE', `/api/notes/${noteId}`)).status, 404)
  assert.equal((await bob('PUT', `/api/pages/${pageId}`, { title: 'Hacked', content })).status, 404)
  assert.equal((await bob('DELETE', `/api/pages/${pageId}`)).status, 404)
  assert.equal((await bob('PATCH', `/api/binders/${binderId}`, { title: 'Hacked' })).status, 404)
  assert.equal((await bob('DELETE', `/api/binders/${binderId}`)).status, 404)
  assert.equal((await bob('POST', '/api/notes', { title: 'Into Alice binder', content, binderId })).status, 400)
  assert.equal((await bob('POST', '/api/reviews', { target: 'note', targetId: noteId, dates: ['2026-01-01'] })).status, 400)
  assert.equal((await bob('PATCH', `/api/reviews/${reviewId}`, { done: true })).status, 404)
  await bob('DELETE', `/api/reviews/${reviewId}`)
  await bob('DELETE', `/api/routines/${routineId}`)

  // Everything of Alice's survived.
  assert.equal((await alice('GET', `/api/notes/${noteId}`)).body.title, 'Secret')
  assert.equal((await alice('GET', '/api/pages')).body.length, 1)
  assert.equal((await alice('GET', '/api/reviews')).body.length, 1)
  assert.equal((await alice('GET', '/api/routines')).body.length, 1)
  assert.equal((await alice('GET', `/api/notes?binder=${binderId}`)).body.length, 1)
})

test('data from before accounts goes to the owner email only', async () => {
  const old = new DatabaseSync(dbFile)
  old.prepare("INSERT INTO binders (title, color, created_at) VALUES ('Old binder', 'red', datetime('now'))").run()
  old.close()

  const stranger = as(person('stranger'))
  assert.ok(!(await stranger('GET', '/api/binders')).body.some((b) => b.title === 'Old binder'))

  const owner = as(person('owner', 'Owner@Example.com'))
  assert.ok((await owner('GET', '/api/binders')).body.some((b) => b.title === 'Old binder'))
  assert.ok(!(await stranger('GET', '/api/binders')).body.some((b) => b.title === 'Old binder'))
})

test('writes from another site are refused, and signing out ends the session', async () => {
  const token = person('carol')
  const bad = await fetch(base + '/api/binders', { method: 'POST', headers: { cookie: `eshelf_session=${token}`, origin: 'https://evil.example', 'content-type': 'application/json' }, body: JSON.stringify({ title: 'x', color: 'blue' }) })
  assert.equal(bad.status, 403)

  auth.signOut({ headers: { cookie: `eshelf_session=${token}` } })
  assert.equal((await fetch(base + '/api/binders', { headers: { cookie: `eshelf_session=${token}` } })).status, 401)
})

test('Garmr reporting a sign-out ends that person\'s sessions, and only for Garmr', async () => {
  const dave = person('dave')
  const dave2 = person('dave') // a second device
  const erin = person('erin')
  const notice = (authorization, sub = 'dave') => fetch(base + '/api/auth/backchannel-logout', { method: 'POST', headers: { authorization, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ sub }) }) // no Origin, like Garmr
  const status = async (token) => (await fetch(base + '/api/binders', { headers: { cookie: `eshelf_session=${token}` } })).status

  for (const bad of ['', 'Basic bm9wZTpub3Bl']) assert.equal((await notice(bad)).status, 401)
  assert.equal(await status(dave), 200)

  const good = `Basic ${Buffer.from('eshelf-id:eshelf-secret').toString('base64')}`
  assert.equal((await notice(good, '')).status, 400)
  assert.equal((await notice(good)).status, 204)

  assert.equal(await status(dave), 401)
  assert.equal(await status(dave2), 401)
  assert.equal(await status(erin), 200)
})

test('signing out sends the person to Garmr\'s logout, so the next visit needs a real sign-in', async () => {
  const res = await fetch(base + '/api/auth/logout', { method: 'POST', headers: { cookie: `eshelf_session=${person('frank')}`, origin: 'https://shelf.example.com' } })
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { redirect: 'https://auth.example.com/logout' })
})

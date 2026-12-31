import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { startServer, origin } from './server.js'

// A stand-in for Garmr: its discovery document and a token endpoint that returns whatever claims the test set.
let issuer, claims
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const garmr = createServer((req, res) => {
  const now = Math.floor(Date.now() / 1000)
  const body = req.url === '/token'
    ? { access_token: 'a', token_type: 'bearer', id_token: `${b64({ alg: 'RS256' })}.${b64({ iss: issuer, aud: 'eshelf-id', iat: now, exp: now + 60, ...claims })}.c2ln` }
    : { issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token` }
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify(body))
}).listen(0, '127.0.0.1')
await once(garmr, 'listening')
issuer = `http://127.0.0.1:${garmr.address().port}`

const { server, base } = await startServer({ OIDC_ISSUER: issuer, OIDC_CLIENT_ID: 'eshelf-id', OIDC_CLIENT_SECRET: 'eshelf-secret' })
after(() => { server.close(); garmr.close() })

const get = (path, cookie = '') => fetch(base + path, { redirect: 'manual', headers: { cookie } })
const begin = async () => {
  const res = await get('/api/auth/login')
  const url = new URL(res.headers.get('location'))
  return { res, url, state: url.searchParams.get('state'), cookie: res.headers.getSetCookie()[0].split(';')[0] }
}
const finish = (state, cookie) => get(`/api/auth/callback?code=c&state=${state}`, cookie)

test('login sends the browser to the provider with state and PKCE', async () => {
  const { res, url, state, cookie } = await begin()
  assert.equal(res.status, 302)
  assert.equal(url.origin + url.pathname, `${issuer}/authorize`)
  assert.equal(url.searchParams.get('redirect_uri'), `${origin}/api/auth/callback`)
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
  assert.equal(cookie, `eshelf_login=${state}`)
  assert.match(res.headers.getSetCookie()[0], /HttpOnly; SameSite=Lax;.*Secure/)
})

test('a callback signs the person in, once', async () => {
  claims = { sub: 'gina', email: 'gina@example.com', name: 'Gina' }
  const { state, cookie } = await begin()
  const res = await finish(state, cookie)
  assert.equal(res.status, 302)
  assert.equal(res.headers.get('location'), '/')
  const session = res.headers.getSetCookie().find((c) => c.startsWith('eshelf_session=')).split(';')[0]
  assert.deepEqual(await (await get('/api/auth/me', session)).json(), { email: 'gina@example.com', name: 'Gina' })
  assert.equal((await finish(state, cookie)).status, 400)
})

test('a callback with a state this browser was not given is refused', async () => {
  const mine = await begin(), theirs = await begin()
  for (const [state, cookie] of [['made-up', 'eshelf_login=made-up'], [mine.state, ''], [theirs.state, mine.cookie]]) {
    const res = await finish(state, cookie)
    assert.equal(res.status, 400)
    assert.deepEqual(res.headers.getSetCookie(), [])
  }
})

test('a sign-in expires after ten minutes', async (t) => {
  const { state, cookie } = await begin()
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 11 * 60e3 })
  assert.equal((await finish(state, cookie)).status, 400)
})

test('a provider that returns no email signs nobody in', async () => {
  claims = { sub: 'hal' }
  const { state, cookie } = await begin()
  const res = await finish(state, cookie)
  assert.equal(res.status, 400)
  assert.deepEqual(res.headers.getSetCookie(), [])
})

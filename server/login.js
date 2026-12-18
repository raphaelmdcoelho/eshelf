import { createHash, timingSafeEqual } from 'node:crypto'
import * as oidc from 'openid-client'
import { SESSION_COOKIE } from './auth.js'

const LOGIN_COOKIE = 'eshelf_login'
const LOGIN_MS = 10 * 60e3
const SESSION_SECONDS = 14 * 86400

/** Sign-in with Garmr (OpenID Connect, code flow with PKCE). Settings come from the environment; without them sign-in answers 503. */
export function createLogin({ auth, send, env = process.env }) {
  const { OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, PUBLIC_URL } = env
  const configured = OIDC_ISSUER && OIDC_CLIENT_ID && OIDC_CLIENT_SECRET && PUBLIC_URL
  const redirectUri = configured && new URL('/api/auth/callback', PUBLIC_URL).href
  const secure = configured && new URL(PUBLIC_URL).protocol === 'https:' ? '; Secure' : ''

  let discovered // shortcut: the provider's metadata is cached for the life of the process; restart the API if the issuer changes
  const provider = () =>
    (discovered ??= oidc
      .discovery(new URL(OIDC_ISSUER), OIDC_CLIENT_ID, undefined, oidc.ClientSecretBasic(OIDC_CLIENT_SECRET), new URL(OIDC_ISSUER).protocol === 'http:' ? { execute: [oidc.allowInsecureRequests] } : undefined)
      .catch((err) => ((discovered = undefined), Promise.reject(err))))

  // shortcut: pending sign-ins live in memory (a restart only cancels sign-ins in flight); bounded by the TTL sweep below.
  const pending = new Map()
  const cookie = (name, value, seconds) => `${name}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${seconds}${secure}`
  const readCookie = (req, name) => req.headers.cookie?.split(';').map((c) => c.trim().split('=')).find(([k]) => k === name)?.[1]

  const fail = (res, status, message) => send(res, status, { error: message })

  async function login(req, res) {
    const now = Date.now()
    for (const [s, p] of pending) if (p.expires < now) pending.delete(s)
    const state = oidc.randomState()
    const verifier = oidc.randomPKCECodeVerifier()
    pending.set(state, { verifier, expires: now + LOGIN_MS })
    const url = oidc.buildAuthorizationUrl(await provider(), {
      redirect_uri: redirectUri,
      scope: 'openid email profile',
      state,
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: 'S256',
    })
    res.writeHead(302, { Location: url.href, 'Set-Cookie': cookie(LOGIN_COOKIE, state, LOGIN_MS / 1000) })
    res.end()
  }

  async function callback(req, res) {
    const url = new URL(req.url, PUBLIC_URL)
    const state = url.searchParams.get('state')
    const flow = state && pending.get(state)
    pending.delete(state)
    // The state must be one we issued, still fresh, and tied to this browser by its cookie.
    if (!flow || flow.expires < Date.now() || readCookie(req, LOGIN_COOKIE) !== state) return fail(res, 400, 'Sign-in expired or invalid, start again')
    const tokens = await oidc.authorizationCodeGrant(await provider(), new URL(redirectUri + url.search), { pkceCodeVerifier: flow.verifier, expectedState: state })
    const { sub, email, name } = tokens.claims() ?? {}
    if (typeof sub !== 'string' || typeof email !== 'string') return fail(res, 400, 'The identity provider did not return an email')
    const token = auth.signIn({ sub, email, name: typeof name === 'string' ? name : undefined })
    res.writeHead(302, { Location: '/', 'Set-Cookie': [cookie(SESSION_COOKIE, token, SESSION_SECONDS), cookie(LOGIN_COOKIE, '', 0)] })
    res.end()
  }

  // Garmr calls this when someone signs out there. It proves itself with EShelf's own client credentials, not a cookie.
  async function backchannelLogout(req, res) {
    const digest = (s) => createHash('sha256').update(s).digest()
    const expected = `Basic ${Buffer.from(`${OIDC_CLIENT_ID}:${OIDC_CLIENT_SECRET}`).toString('base64')}`
    if (!timingSafeEqual(digest(expected), digest(req.headers.authorization ?? ''))) return fail(res, 401, 'Unauthorized')
    let body = ''
    for await (const chunk of req) if ((body += chunk).length > 1024) return fail(res, 413, 'Too large')
    const sub = new URLSearchParams(body).get('sub')
    if (!sub) return fail(res, 400, 'sub is required')
    auth.signOutEveryone(sub)
    res.writeHead(204)
    res.end()
  }

  /** Answers /api/auth/*; `uid` is the signed-in person, if any. */
  return async (req, res, uid) => {
    const path = req.url.split('?')[0]
    try {
      if (path === '/api/auth/me' && req.method === 'GET') return uid ? send(res, 200, auth.user(uid)) : fail(res, 401, 'Sign in required')
      if (path === '/api/auth/logout' && req.method === 'POST') {
        auth.signOut(req)
        // Leaving EShelf also ends the Garmr session (without telling other apps), so EShelf needs a real sign-in next time.
        res.writeHead(200, { 'Content-Type': 'application/json', 'Set-Cookie': cookie(SESSION_COOKIE, '', 0) })
        return res.end(JSON.stringify({ redirect: configured ? new URL('/logout', OIDC_ISSUER).href : '/' }))
      }
      if (!configured) return fail(res, 503, 'Sign-in is not configured')
      if (path === '/api/auth/backchannel-logout' && req.method === 'POST') return await backchannelLogout(req, res)
      if (path === '/api/auth/login' && req.method === 'GET') return await login(req, res)
      if (path === '/api/auth/callback' && req.method === 'GET') return await callback(req, res)
      return fail(res, 404, 'Not found')
    } catch (err) {
      console.error(err)
      return fail(res, 502, 'Sign-in failed, try again')
    }
  }
}

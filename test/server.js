// Starts the API on a throwaway database for one test file (node runs each file in its own process). Not a test file itself.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'

export const origin = 'https://shelf.example.com'

export async function startServer(env = {}) {
  Object.assign(process.env, { DB_FILE: join(mkdtempSync(join(tmpdir(), 'eshelf-')), 'eshelf.db'), PORT: '0', PUBLIC_URL: origin, ...env })
  const { server, auth } = await import('../server/index.js')
  if (!server.listening) await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  // A client that sends a person's cookie, and the matching Origin on writes like the browser does.
  const as = (sub) => {
    const cookie = `eshelf_session=${auth.signIn({ sub, email: `${sub}@example.com`, name: sub })}`
    const send = async (method, path, body, type = 'application/json') => {
      const res = await fetch(base + path, { method, headers: { cookie, origin, ...(body !== undefined && { 'content-type': type }) }, body: type === 'application/json' && body !== undefined && typeof body !== 'string' ? JSON.stringify(body) : body })
      const bytes = Buffer.from(await res.arrayBuffer())
      const json = res.headers.get('content-type') === 'application/json'
      return { status: res.status, type: res.headers.get('content-type'), body: json ? JSON.parse(bytes) : bytes }
    }
    return Object.assign(send, { cookie }) // for requests the client can't express
  }
  return { server, auth, base, as }
}

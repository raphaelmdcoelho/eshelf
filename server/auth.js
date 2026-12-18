import { createHash, randomBytes } from 'node:crypto'

export const SESSION_COOKIE = 'eshelf_session'
const SESSION_MS = 14 * 864e5
// Everything a person owns. Rows from before accounts have no owner (NULL) and are claimed by OWNER_EMAIL's first sign-in.
export const OWNED = ['binders', 'notes', 'pages', 'reviews', 'routines']

const hash = (token) => createHash('sha256').update(token).digest('hex')

export function createAuth(db, ownerEmail) {
  db.exec(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, sub TEXT NOT NULL UNIQUE, email TEXT NOT NULL, name TEXT)`)
  db.exec(`CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at INTEGER NOT NULL)`)

  const cookieToken = (req) => req.headers.cookie?.split(';').map((c) => c.trim().split('=')).find(([k]) => k === SESSION_COOKIE)?.[1]

  return {
    /** The signed-in person's id, or undefined. */
    userId(req) {
      const token = cookieToken(req)
      if (!token) return undefined
      return db.prepare('SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?').get(hash(token), Date.now())?.user_id
    },
    /** Records a person who signed in at the identity provider and returns a new session token. */
    signIn({ sub, email, name }) {
      db.prepare('INSERT INTO users (sub, email, name) VALUES (?, ?, ?) ON CONFLICT(sub) DO UPDATE SET email = excluded.email, name = excluded.name').run(sub, email, name ?? null)
      const { id } = db.prepare('SELECT id FROM users WHERE sub = ?').get(sub)
      if (ownerEmail && email.toLowerCase() === ownerEmail.toLowerCase()) {
        for (const tbl of OWNED) db.prepare(`UPDATE ${tbl} SET owner_id = ? WHERE owner_id IS NULL`).run(id)
      }
      db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now())
      const token = randomBytes(32).toString('base64url')
      db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(hash(token), id, Date.now() + SESSION_MS)
      return token
    },
    signOut(req) {
      const token = cookieToken(req)
      if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash(token))
    },
    /** Ends every session of the person with this identity-provider id (Garmr reports they signed out there). */
    signOutEveryone(sub) {
      db.prepare('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE sub = ?)').run(sub)
    },
    user: (id) => db.prepare('SELECT email, name FROM users WHERE id = ?').get(id),
  }
}

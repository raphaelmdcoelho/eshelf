import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { createAuth, OWNED } from './auth.js'
import { createLogin } from './login.js'

const PORT = process.env.PORT ?? 3001
const DB_FILE = process.env.DB_FILE ?? 'data/eshelf.db'

mkdirSync(dirname(DB_FILE), { recursive: true })
// Uploaded images live next to the DB (same volume, same backup), named by content hash.
const IMG_DIR = join(dirname(DB_FILE), 'images')
mkdirSync(IMG_DIR, { recursive: true })
const IMG_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }
const IMG_MAX = 10e6
const db = new DatabaseSync(DB_FILE)
db.exec(`CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`)

// Migrate databases created before notes had a color.
if (!db.prepare('PRAGMA table_info(notes)').all().some((c) => c.name === 'color')) {
  db.exec("ALTER TABLE notes ADD COLUMN color TEXT NOT NULL DEFAULT 'default'")
}

if (!db.prepare('PRAGMA table_info(notes)').all().some((c) => c.name === 'tags')) {
  db.exec("ALTER TABLE notes ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'")
}

if (!db.prepare('PRAGMA table_info(notes)').all().some((c) => c.name === 'content')) {
  db.exec("ALTER TABLE notes ADD COLUMN content TEXT NOT NULL DEFAULT '{}'")
}

// A key the editor makes up for each new note: sending the same note again finds it instead of adding another.
if (!db.prepare('PRAGMA table_info(notes)').all().some((c) => c.name === 'client_key')) {
  db.exec('ALTER TABLE notes ADD COLUMN client_key TEXT')
}

db.exec(`CREATE TABLE IF NOT EXISTS binders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL
)`)
if (!db.prepare('PRAGMA table_info(binders)').all().some((c) => c.name === 'color')) {
  db.exec("ALTER TABLE binders ADD COLUMN color TEXT NOT NULL DEFAULT 'blue'")
}
const BINDER_COLORS = ['blue', 'red', 'yellow']
// Notes now live in a binder; notes from before binders go into a default one.
if (!db.prepare('PRAGMA table_info(notes)').all().some((c) => c.name === 'binder_id')) {
  db.exec('ALTER TABLE notes ADD COLUMN binder_id INTEGER')
}
if (db.prepare('SELECT 1 FROM notes WHERE binder_id IS NULL').get()) {
  const id = db.prepare("INSERT INTO binders (title) VALUES ('My binder')").run().lastInsertRowid
  db.prepare('UPDATE notes SET binder_id = ? WHERE binder_id IS NULL').run(id)
}

db.exec(`CREATE TABLE IF NOT EXISTS pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '{}'
)`)
// Binders and pages predate created_at; ALTER can't default to CURRENT_TIMESTAMP, so backfill existing rows with now.
for (const tbl of ['binders', 'pages']) {
  if (!db.prepare(`PRAGMA table_info(${tbl})`).all().some((c) => c.name === 'created_at')) {
    db.exec(`ALTER TABLE ${tbl} ADD COLUMN created_at TEXT`)
    db.exec(`UPDATE ${tbl} SET created_at = datetime('now')`)
  }
}
db.exec(`CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target TEXT NOT NULL,
  target_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0
)`)
db.exec(`CREATE TABLE IF NOT EXISTS routines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  every_days INTEGER NOT NULL,
  times INTEGER NOT NULL
)`)
// Accounts: every row has an owner. Databases from before accounts get the column, empty until the owner signs in.
for (const tbl of OWNED) {
  if (!db.prepare(`PRAGMA table_info(${tbl})`).all().some((c) => c.name === 'owner_id')) db.exec(`ALTER TABLE ${tbl} ADD COLUMN owner_id INTEGER`)
}
export const auth = createAuth(db, process.env.OWNER_EMAIL)

const listPages = db.prepare('SELECT id, title FROM pages WHERE owner_id = ? ORDER BY id DESC')
const getPage = db.prepare('SELECT id, title, content FROM pages WHERE id = ? AND owner_id = ?')
const insertPage = db.prepare("INSERT INTO pages (title, content, created_at, owner_id) VALUES (?, ?, datetime('now'), ?)")
const updatePage = db.prepare('UPDATE pages SET title = ?, content = ? WHERE id = ? AND owner_id = ?')
const deletePage = db.prepare('DELETE FROM pages WHERE id = ? AND owner_id = ?')
const listAllNotes = db.prepare('SELECT n.id, n.title, b.title AS binder FROM notes n JOIN binders b ON b.id = n.binder_id WHERE n.owner_id = ? ORDER BY b.id DESC, n.id DESC')

// Review schedule: one row per date to review a note or page; routines are reusable "every N days, M times" templates.
// Inner joins hide reviews whose note/page was deleted.
const listReviews = db.prepare(`SELECT r.id, r.target, r.target_id AS targetId, r.date, r.done, COALESCE(n.title, p.title) AS title FROM reviews r
  LEFT JOIN notes n ON r.target = 'note' AND n.id = r.target_id LEFT JOIN pages p ON r.target = 'page' AND p.id = r.target_id
  WHERE r.owner_id = ? AND COALESCE(n.id, p.id) IS NOT NULL ORDER BY r.date, r.id`)
const insertReview = db.prepare('INSERT INTO reviews (target, target_id, date, owner_id) VALUES (?, ?, ?, ?)')
const targetExists = { note: db.prepare('SELECT 1 FROM notes WHERE id = ? AND owner_id = ?'), page: db.prepare('SELECT 1 FROM pages WHERE id = ? AND owner_id = ?') }
const DATE = /^\d{4}-\d{2}-\d{2}$/
const listRoutines = db.prepare('SELECT id, title, every_days AS everyDays, times FROM routines WHERE owner_id = ? ORDER BY id DESC')
const insertRoutine = db.prepare('INSERT INTO routines (title, every_days, times, owner_id) VALUES (?, ?, ?, ?)')

const COLORS = ['default', 'red', 'yellow', 'green', 'blue', 'purple']
const listNotes = db.prepare('SELECT id, title, body, color, tags, created_at FROM notes WHERE binder_id = ? AND owner_id = ? ORDER BY id DESC')
const listBinders = db.prepare('SELECT id, title, color FROM binders WHERE owner_id = ? ORDER BY id DESC')
const insertBinder = db.prepare("INSERT INTO binders (title, color, created_at, owner_id) VALUES (?, ?, datetime('now'), ?)")
const updateBinder = db.prepare('UPDATE binders SET title = COALESCE(?, title), color = COALESCE(?, color) WHERE id = ? AND owner_id = ?')
const deleteBinder = db.prepare('DELETE FROM binders WHERE id = ? AND owner_id = ?')
const deleteBinderNotes = db.prepare('DELETE FROM notes WHERE binder_id = ? AND owner_id = ?')
const hasBinder = db.prepare('SELECT 1 FROM binders WHERE id = ? AND owner_id = ?')
const validTitle = (b) => typeof b.title === 'string' && b.title.trim() && b.title.length <= 200
const getNote = db.prepare('SELECT id, title, content FROM notes WHERE id = ? AND owner_id = ?')
const deleteNote = db.prepare('DELETE FROM notes WHERE id = ? AND owner_id = ?')
const setColor = db.prepare('UPDATE notes SET color = COALESCE(?, color), tags = COALESCE(?, tags) WHERE id = ? AND owner_id = ?')
const validTags = (t) => Array.isArray(t) && t.length <= 10 && t.every((x) => typeof x === 'string' && x.length >= 1 && x.length <= 30)

const insertNote = db.prepare('INSERT INTO notes (title, content, binder_id, owner_id, client_key) VALUES (?, ?, ?, ?, ?)')
const noteByKey = db.prepare('SELECT id FROM notes WHERE client_key = ? AND owner_id = ?')
const validKey = (k) => k === undefined || (typeof k === 'string' && k.length >= 8 && k.length <= 64)
const updateNote = db.prepare('UPDATE notes SET title = ?, content = ? WHERE id = ? AND owner_id = ?')

// Reads a JSON body (capped at 5 MB) and answers 400 if it can't be handled.
const readJson = (req, res, handle) => {
  let raw = ''
  req.on('data', (chunk) => {
    raw += chunk
    if (raw.length > 5e6) req.destroy()
  })
  req.on('end', () => {
    try {
      handle(JSON.parse(raw))
    } catch {
      send(res, 400, { error: 'Invalid body' })
    }
  })
}
const validNote = (b) => typeof b.title === 'string' && b.title.trim() && b.title.length <= 200 && b.content && typeof b.content === 'object'

const send = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(data))
}

// Behind the proxy the browser's Origin is the public one; when PUBLIC_URL is set, writes from any other site are refused.
const OWN_ORIGIN = process.env.PUBLIC_URL && new URL(process.env.PUBLIC_URL).origin

const handleAuth = createLogin({ auth, send })

export const server = createServer((req, res) => {
  // Drop connections that stay open too long instead of leaving them stuck.
  req.setTimeout(10_000, () => req.destroy())

  // Garmr's server-to-server logout notice has no Origin; it authenticates with client credentials instead.
  if (req.method !== 'GET' && OWN_ORIGIN && req.headers.origin !== OWN_ORIGIN && req.url !== '/api/auth/backchannel-logout') return send(res, 403, { error: 'Cross-origin request refused' })
  const uid = auth.userId(req)
  if (req.url.startsWith('/api/auth/')) return handleAuth(req, res, uid)
  if (!uid) return send(res, 401, { error: 'Sign in required' })

  if (req.method === 'POST' && req.url === '/api/images') {
    const ext = IMG_TYPES[req.headers['content-type']]
    if (!ext) return send(res, 415, { error: 'Unsupported image type' })
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size <= IMG_MAX) return chunks.push(c)
      // Too big: read the rest and throw it away, because hanging up mid-upload loses the answer. Far past the limit, hang up anyway.
      chunks.length = 0
      if (size > IMG_MAX * 3) req.destroy()
    })
    return req.on('end', () => {
      if (size > IMG_MAX) return send(res, 413, { error: 'Image too large' })
      if (!size) return send(res, 400, { error: 'Empty image' })
      const body = Buffer.concat(chunks)
      const name = `${createHash('sha1').update(body).digest('hex')}.${ext}`
      writeFileSync(join(IMG_DIR, name), body)
      send(res, 201, { src: `/api/images/${name}` })
    })
  }
  const img = req.method === 'GET' && req.url.match(/^\/api\/images\/([a-f0-9]{40}\.(png|jpg|webp|gif))$/)
  if (img) {
    const file = join(IMG_DIR, img[1])
    if (!existsSync(file)) return send(res, 404, { error: 'Not found' })
    res.writeHead(200, { 'Content-Type': Object.keys(IMG_TYPES).find((k) => IMG_TYPES[k] === img[2]), 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' })
    return res.end(readFileSync(file))
  }

  if (req.method === 'GET' && req.url === '/api/binders') return send(res, 200, listBinders.all(uid))
  if (req.method === 'POST' && req.url === '/api/binders') {
    return readJson(req, res, (b) => {
      if (!validTitle(b) || !BINDER_COLORS.includes(b.color)) return send(res, 400, { error: 'Invalid binder' })
      send(res, 201, { id: Number(insertBinder.run(b.title.trim(), b.color, uid).lastInsertRowid) })
    })
  }
  const binder = req.url.match(/^\/api\/binders\/(\d+)$/)
  if (binder && req.method === 'PATCH') {
    return readJson(req, res, (b) => {
      // Either field may be sent alone: rename or recolor.
      if ((b.title === undefined ? b.color === undefined : !validTitle(b)) || (b.color !== undefined && !BINDER_COLORS.includes(b.color))) return send(res, 400, { error: 'Invalid binder' })
      if (!updateBinder.run(b.title?.trim() ?? null, b.color ?? null, Number(binder[1]), uid).changes) return send(res, 404, { error: 'Not found' })
      send(res, 200, { id: Number(binder[1]) })
    })
  }
  if (binder && req.method === 'DELETE') {
    if (!hasBinder.get(Number(binder[1]), uid)) return send(res, 404, { error: 'Not found' })
    deleteBinderNotes.run(Number(binder[1]), uid)
    if (!deleteBinder.run(Number(binder[1]), uid).changes) return send(res, 404, { error: 'Not found' })
    return send(res, 200, { id: Number(binder[1]) })
  }

  if (req.method === 'GET' && req.url === '/api/notes') return send(res, 200, listAllNotes.all(uid))
  if (req.method === 'GET' && req.url === '/api/pages') return send(res, 200, listPages.all(uid))
  if (req.method === 'POST' && req.url === '/api/pages') {
    return readJson(req, res, (b) => {
      if (!validTitle(b)) return send(res, 400, { error: 'Invalid page' })
      send(res, 201, { id: Number(insertPage.run(b.title.trim(), '{"strokes":[],"texts":[]}', uid).lastInsertRowid) })
    })
  }
  const pg = req.url.match(/^\/api\/pages\/(\d+)$/)
  if (pg && req.method === 'GET') {
    const row = getPage.get(Number(pg[1]), uid)
    return row ? send(res, 200, { ...row, content: JSON.parse(row.content) }) : send(res, 404, { error: 'Not found' })
  }
  if (pg && req.method === 'PUT') {
    return readJson(req, res, (b) => {
      if (!validNote(b)) return send(res, 400, { error: 'Invalid page' })
      if (!updatePage.run(b.title.trim(), JSON.stringify(b.content), Number(pg[1]), uid).changes) return send(res, 404, { error: 'Not found' })
      send(res, 200, { id: Number(pg[1]) })
    })
  }
  if (pg && req.method === 'DELETE') {
    if (!deletePage.run(Number(pg[1]), uid).changes) return send(res, 404, { error: 'Not found' })
    return send(res, 200, { id: Number(pg[1]) })
  }

  if (req.method === 'GET' && req.url === '/api/activity') {
    const q = (tbl) => db.prepare(`SELECT substr(created_at, 1, 7) AS month, COUNT(*) AS n FROM ${tbl} WHERE owner_id = ? GROUP BY month`).all(uid)
    // Reviews are counted in the month of their scheduled date: done is a flag with no timestamp.
    const rv = (t) => db.prepare("SELECT substr(date, 1, 7) AS month, COUNT(*) AS n FROM reviews WHERE done = 1 AND target = ? AND owner_id = ? GROUP BY month").all(t, uid)
    return send(res, 200, { binders: q('binders'), notes: q('notes'), pages: q('pages'), notesReviewed: rv('note'), pagesReviewed: rv('page') })
  }
  if (req.method === 'GET' && req.url === '/api/reviews') return send(res, 200, listReviews.all(uid))
  if (req.method === 'POST' && req.url === '/api/reviews') {
    return readJson(req, res, (b) => {
      const ok = targetExists[b.target]?.get(b.targetId, uid) && Array.isArray(b.dates) && b.dates.length > 0 && b.dates.length <= 100 && b.dates.every((d) => DATE.test(d))
      if (!ok) return send(res, 400, { error: 'Invalid review' })
      for (const d of b.dates) insertReview.run(b.target, b.targetId, d, uid)
      send(res, 201, { count: b.dates.length })
    })
  }
  const rev = req.url.match(/^\/api\/reviews\/(\d+)$/)
  if (rev && req.method === 'DELETE') {
    db.prepare('DELETE FROM reviews WHERE id = ? AND owner_id = ?').run(Number(rev[1]), uid)
    return send(res, 200, { id: Number(rev[1]) })
  }
  if (rev && req.method === 'PATCH') {
    return readJson(req, res, (b) => {
      if (typeof b.done !== 'boolean') return send(res, 400, { error: 'Invalid review' })
      if (!db.prepare('UPDATE reviews SET done = ? WHERE id = ? AND owner_id = ?').run(+b.done, Number(rev[1]), uid).changes) return send(res, 404, { error: 'Not found' })
      send(res, 200, { id: Number(rev[1]) })
    })
  }
  if (req.method === 'GET' && req.url === '/api/routines') return send(res, 200, listRoutines.all(uid))
  if (req.method === 'POST' && req.url === '/api/routines') {
    return readJson(req, res, (b) => {
      const int = (n, max) => Number.isInteger(n) && n >= 1 && n <= max
      if (!validTitle(b) || !int(b.everyDays, 365) || !int(b.times, 100)) return send(res, 400, { error: 'Invalid routine' })
      send(res, 201, { id: Number(insertRoutine.run(b.title.trim(), b.everyDays, b.times, uid).lastInsertRowid) })
    })
  }
  const rou = req.url.match(/^\/api\/routines\/(\d+)$/)
  if (rou && req.method === 'DELETE') {
    db.prepare('DELETE FROM routines WHERE id = ? AND owner_id = ?').run(Number(rou[1]), uid)
    return send(res, 200, { id: Number(rou[1]) })
  }

  const list = req.method === 'GET' && req.url.match(/^\/api\/notes\?binder=(\d+)$/)
  if (list) {
    try {
      return send(res, 200, listNotes.all(Number(list[1]), uid).map((n) => ({ ...n, tags: JSON.parse(n.tags) })))
    } catch (error) {
      console.error(error)
      return send(res, 500, { error: 'Could not list notes' })
    }
  }
  const del = req.method === 'DELETE' && req.url.match(/^\/api\/notes\/(\d+)$/)
  if (del) {
    if (!deleteNote.run(Number(del[1]), uid).changes) return send(res, 404, { error: 'Not found' })
    return send(res, 200, { id: Number(del[1]) })
  }
  const one = req.method === 'GET' && req.url.match(/^\/api\/notes\/(\d+)$/)
  if (one) {
    const row = getNote.get(Number(one[1]), uid)
    if (!row) return send(res, 404, { error: 'Not found' })
    return send(res, 200, { ...row, content: JSON.parse(row.content) })
  }
  if (req.method === 'POST' && req.url === '/api/notes') {
    return readJson(req, res, (b) => {
      if (!validNote(b) || !validKey(b.clientKey) || !hasBinder.get(b.binderId, uid)) return send(res, 400, { error: 'Invalid note' })
      // Seen before: the answer got lost on the way, and this retry may carry newer edits.
      const seen = b.clientKey && noteByKey.get(b.clientKey, uid)
      if (seen) {
        updateNote.run(b.title.trim(), JSON.stringify(b.content), seen.id, uid)
        return send(res, 200, { id: seen.id })
      }
      send(res, 201, { id: Number(insertNote.run(b.title.trim(), JSON.stringify(b.content), b.binderId, uid, b.clientKey ?? null).lastInsertRowid) })
    })
  }
  const put = req.method === 'PUT' && req.url.match(/^\/api\/notes\/(\d+)$/)
  if (put) {
    return readJson(req, res, (b) => {
      if (!validNote(b)) return send(res, 400, { error: 'Invalid note' })
      if (!updateNote.run(b.title.trim(), JSON.stringify(b.content), Number(put[1]), uid).changes) return send(res, 404, { error: 'Not found' })
      send(res, 200, { id: Number(put[1]) })
    })
  }
  const match = req.method === 'PATCH' && req.url.match(/^\/api\/notes\/(\d+)$/)
  if (match) {
    return readJson(req, res, ({ color, tags }) => {
      // Either field may be sent alone: recolor or retag.
      if ((color === undefined && tags === undefined) || (color !== undefined && !COLORS.includes(color)) || (tags !== undefined && !validTags(tags))) return send(res, 400, { error: 'Invalid note' })
      if (!setColor.run(color ?? null, tags ? JSON.stringify([...new Set(tags)]) : null, Number(match[1]), uid).changes) return send(res, 404, { error: 'Not found' })
      send(res, 200, { id: Number(match[1]) })
    })
  }
  send(res, 404, { error: 'Not found' })
}).listen(PORT, () => console.log(`API on http://localhost:${PORT}`))

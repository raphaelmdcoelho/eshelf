import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'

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

if (!db.prepare('PRAGMA table_info(notes)').all().some((c) => c.name === 'content')) {
  db.exec("ALTER TABLE notes ADD COLUMN content TEXT NOT NULL DEFAULT '{}'")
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
const listPages = db.prepare('SELECT id, title FROM pages ORDER BY id DESC')
const getPage = db.prepare('SELECT id, title, content FROM pages WHERE id = ?')
const insertPage = db.prepare("INSERT INTO pages (title, content, created_at) VALUES (?, ?, datetime('now'))")
const updatePage = db.prepare('UPDATE pages SET title = ?, content = ? WHERE id = ?')
const deletePage = db.prepare('DELETE FROM pages WHERE id = ?')
const listAllNotes = db.prepare('SELECT n.id, n.title, b.title AS binder FROM notes n JOIN binders b ON b.id = n.binder_id ORDER BY b.id DESC, n.id DESC')

// Review schedule: one row per date to review a note or page; routines are reusable "every N days, M times" templates.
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
// Inner joins hide reviews whose note/page was deleted.
const listReviews = db.prepare(`SELECT r.id, r.target, r.target_id AS targetId, r.date, r.done, COALESCE(n.title, p.title) AS title FROM reviews r
  LEFT JOIN notes n ON r.target = 'note' AND n.id = r.target_id LEFT JOIN pages p ON r.target = 'page' AND p.id = r.target_id
  WHERE COALESCE(n.id, p.id) IS NOT NULL ORDER BY r.date, r.id`)
const insertReview = db.prepare('INSERT INTO reviews (target, target_id, date) VALUES (?, ?, ?)')
const targetExists = { note: db.prepare('SELECT 1 FROM notes WHERE id = ?'), page: db.prepare('SELECT 1 FROM pages WHERE id = ?') }
const DATE = /^\d{4}-\d{2}-\d{2}$/
const listRoutines = db.prepare('SELECT id, title, every_days AS everyDays, times FROM routines ORDER BY id DESC')
const insertRoutine = db.prepare('INSERT INTO routines (title, every_days, times) VALUES (?, ?, ?)')

const COLORS = ['default', 'red', 'yellow', 'green', 'blue', 'purple']
const listNotes = db.prepare('SELECT id, title, body, color, created_at FROM notes WHERE binder_id = ? ORDER BY id DESC')
const listBinders = db.prepare('SELECT id, title, color FROM binders ORDER BY id DESC')
const insertBinder = db.prepare("INSERT INTO binders (title, color, created_at) VALUES (?, ?, datetime('now'))")
const updateBinder = db.prepare('UPDATE binders SET title = COALESCE(?, title), color = COALESCE(?, color) WHERE id = ?')
const deleteBinder = db.prepare('DELETE FROM binders WHERE id = ?')
const deleteBinderNotes = db.prepare('DELETE FROM notes WHERE binder_id = ?')
const hasBinder = db.prepare('SELECT 1 FROM binders WHERE id = ?')
const validTitle = (b) => typeof b.title === 'string' && b.title.trim() && b.title.length <= 200
const getNote = db.prepare('SELECT id, title, content FROM notes WHERE id = ?')
const deleteNote = db.prepare('DELETE FROM notes WHERE id = ?')
const setColor = db.prepare('UPDATE notes SET color = ? WHERE id = ?')

const insertNote = db.prepare('INSERT INTO notes (title, content, binder_id) VALUES (?, ?, ?)')
const updateNote = db.prepare('UPDATE notes SET title = ?, content = ? WHERE id = ?')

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

createServer((req, res) => {
  // Drop connections that stay open too long instead of leaving them stuck.
  req.setTimeout(10_000, () => req.destroy())

  if (req.method === 'POST' && req.url === '/api/images') {
    const ext = IMG_TYPES[req.headers['content-type']]
    if (!ext) return send(res, 415, { error: 'Unsupported image type' })
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > IMG_MAX) { send(res, 413, { error: 'Image too large' }); req.destroy() } else chunks.push(c)
    })
    return req.on('end', () => {
      if (size > IMG_MAX || !size) return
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

  if (req.method === 'GET' && req.url === '/api/binders') return send(res, 200, listBinders.all())
  if (req.method === 'POST' && req.url === '/api/binders') {
    return readJson(req, res, (b) => {
      if (!validTitle(b) || !BINDER_COLORS.includes(b.color)) return send(res, 400, { error: 'Invalid binder' })
      send(res, 201, { id: Number(insertBinder.run(b.title.trim(), b.color).lastInsertRowid) })
    })
  }
  const binder = req.url.match(/^\/api\/binders\/(\d+)$/)
  if (binder && req.method === 'PATCH') {
    return readJson(req, res, (b) => {
      // Either field may be sent alone: rename or recolor.
      if ((b.title === undefined ? b.color === undefined : !validTitle(b)) || (b.color !== undefined && !BINDER_COLORS.includes(b.color))) return send(res, 400, { error: 'Invalid binder' })
      if (!updateBinder.run(b.title?.trim() ?? null, b.color ?? null, Number(binder[1])).changes) return send(res, 404, { error: 'Not found' })
      send(res, 200, { id: Number(binder[1]) })
    })
  }
  if (binder && req.method === 'DELETE') {
    deleteBinderNotes.run(Number(binder[1]))
    if (!deleteBinder.run(Number(binder[1])).changes) return send(res, 404, { error: 'Not found' })
    return send(res, 200, { id: Number(binder[1]) })
  }

  if (req.method === 'GET' && req.url === '/api/notes') return send(res, 200, listAllNotes.all())
  if (req.method === 'GET' && req.url === '/api/pages') return send(res, 200, listPages.all())
  if (req.method === 'POST' && req.url === '/api/pages') {
    return readJson(req, res, (b) => {
      if (!validTitle(b)) return send(res, 400, { error: 'Invalid page' })
      send(res, 201, { id: Number(insertPage.run(b.title.trim(), '{"strokes":[],"texts":[]}').lastInsertRowid) })
    })
  }
  const pg = req.url.match(/^\/api\/pages\/(\d+)$/)
  if (pg && req.method === 'GET') {
    const row = getPage.get(Number(pg[1]))
    return row ? send(res, 200, { ...row, content: JSON.parse(row.content) }) : send(res, 404, { error: 'Not found' })
  }
  if (pg && req.method === 'PUT') {
    return readJson(req, res, (b) => {
      if (!validNote(b)) return send(res, 400, { error: 'Invalid page' })
      if (!updatePage.run(b.title.trim(), JSON.stringify(b.content), Number(pg[1])).changes) return send(res, 404, { error: 'Not found' })
      send(res, 200, { id: Number(pg[1]) })
    })
  }
  if (pg && req.method === 'DELETE') {
    if (!deletePage.run(Number(pg[1])).changes) return send(res, 404, { error: 'Not found' })
    return send(res, 200, { id: Number(pg[1]) })
  }

  if (req.method === 'GET' && req.url === '/api/activity') {
    const q = (tbl) => db.prepare(`SELECT substr(created_at, 1, 7) AS month, COUNT(*) AS n FROM ${tbl} GROUP BY month`).all()
    // Reviews are counted in the month of their scheduled date: done is a flag with no timestamp.
    const rv = (t) => db.prepare("SELECT substr(date, 1, 7) AS month, COUNT(*) AS n FROM reviews WHERE done = 1 AND target = ? GROUP BY month").all(t)
    return send(res, 200, { binders: q('binders'), notes: q('notes'), pages: q('pages'), notesReviewed: rv('note'), pagesReviewed: rv('page') })
  }
  if (req.method === 'GET' && req.url === '/api/reviews') return send(res, 200, listReviews.all())
  if (req.method === 'POST' && req.url === '/api/reviews') {
    return readJson(req, res, (b) => {
      const ok = targetExists[b.target]?.get(b.targetId) && Array.isArray(b.dates) && b.dates.length > 0 && b.dates.length <= 100 && b.dates.every((d) => DATE.test(d))
      if (!ok) return send(res, 400, { error: 'Invalid review' })
      for (const d of b.dates) insertReview.run(b.target, b.targetId, d)
      send(res, 201, { count: b.dates.length })
    })
  }
  const rev = req.url.match(/^\/api\/reviews\/(\d+)$/)
  if (rev && req.method === 'DELETE') {
    db.prepare('DELETE FROM reviews WHERE id = ?').run(Number(rev[1]))
    return send(res, 200, { id: Number(rev[1]) })
  }
  if (rev && req.method === 'PATCH') {
    return readJson(req, res, (b) => {
      if (typeof b.done !== 'boolean') return send(res, 400, { error: 'Invalid review' })
      if (!db.prepare('UPDATE reviews SET done = ? WHERE id = ?').run(+b.done, Number(rev[1])).changes) return send(res, 404, { error: 'Not found' })
      send(res, 200, { id: Number(rev[1]) })
    })
  }
  if (req.method === 'GET' && req.url === '/api/routines') return send(res, 200, listRoutines.all())
  if (req.method === 'POST' && req.url === '/api/routines') {
    return readJson(req, res, (b) => {
      const int = (n, max) => Number.isInteger(n) && n >= 1 && n <= max
      if (!validTitle(b) || !int(b.everyDays, 365) || !int(b.times, 100)) return send(res, 400, { error: 'Invalid routine' })
      send(res, 201, { id: Number(insertRoutine.run(b.title.trim(), b.everyDays, b.times).lastInsertRowid) })
    })
  }
  const rou = req.url.match(/^\/api\/routines\/(\d+)$/)
  if (rou && req.method === 'DELETE') {
    db.prepare('DELETE FROM routines WHERE id = ?').run(Number(rou[1]))
    return send(res, 200, { id: Number(rou[1]) })
  }

  const list = req.method === 'GET' && req.url.match(/^\/api\/notes\?binder=(\d+)$/)
  if (list) {
    try {
      return send(res, 200, listNotes.all(Number(list[1])))
    } catch (error) {
      console.error(error)
      return send(res, 500, { error: 'Could not list notes' })
    }
  }
  const del = req.method === 'DELETE' && req.url.match(/^\/api\/notes\/(\d+)$/)
  if (del) {
    if (!deleteNote.run(Number(del[1])).changes) return send(res, 404, { error: 'Not found' })
    return send(res, 200, { id: Number(del[1]) })
  }
  const one = req.method === 'GET' && req.url.match(/^\/api\/notes\/(\d+)$/)
  if (one) {
    const row = getNote.get(Number(one[1]))
    if (!row) return send(res, 404, { error: 'Not found' })
    return send(res, 200, { ...row, content: JSON.parse(row.content) })
  }
  if (req.method === 'POST' && req.url === '/api/notes') {
    return readJson(req, res, (b) => {
      if (!validNote(b) || !hasBinder.get(b.binderId)) return send(res, 400, { error: 'Invalid note' })
      send(res, 201, { id: Number(insertNote.run(b.title.trim(), JSON.stringify(b.content), b.binderId).lastInsertRowid) })
    })
  }
  const put = req.method === 'PUT' && req.url.match(/^\/api\/notes\/(\d+)$/)
  if (put) {
    return readJson(req, res, (b) => {
      if (!validNote(b)) return send(res, 400, { error: 'Invalid note' })
      if (!updateNote.run(b.title.trim(), JSON.stringify(b.content), Number(put[1])).changes) return send(res, 404, { error: 'Not found' })
      send(res, 200, { id: Number(put[1]) })
    })
  }
  const match = req.method === 'PATCH' && req.url.match(/^\/api\/notes\/(\d+)$/)
  if (match) {
    let raw = ''
    req.on('data', (chunk) => (raw += chunk))
    req.on('end', () => {
      try {
        const { color } = JSON.parse(raw)
        if (!COLORS.includes(color)) return send(res, 400, { error: 'Invalid color' })
        if (!setColor.run(color, Number(match[1])).changes) return send(res, 404, { error: 'Not found' })
        send(res, 200, { id: Number(match[1]), color })
      } catch {
        send(res, 400, { error: 'Invalid body' })
      }
    })
    return
  }
  send(res, 404, { error: 'Not found' })
}).listen(PORT, () => console.log(`API on http://localhost:${PORT}`))

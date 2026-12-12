import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'

const PORT = process.env.PORT ?? 3001
const DB_FILE = process.env.DB_FILE ?? 'data/eshelf.db'

mkdirSync(dirname(DB_FILE), { recursive: true })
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

const COLORS = ['default', 'red', 'orange', 'yellow', 'green', 'blue', 'purple']
const listNotes = db.prepare('SELECT id, title, body, color, created_at FROM notes WHERE binder_id = ? ORDER BY id DESC')
const listBinders = db.prepare('SELECT id, title, color FROM binders ORDER BY id DESC')
const insertBinder = db.prepare('INSERT INTO binders (title, color) VALUES (?, ?)')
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

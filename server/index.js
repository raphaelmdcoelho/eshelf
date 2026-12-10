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

const COLORS = ['default', 'red', 'orange', 'yellow', 'green', 'blue', 'purple']
const listNotes = db.prepare('SELECT id, title, body, color, created_at FROM notes ORDER BY id DESC')
const setColor = db.prepare('UPDATE notes SET color = ? WHERE id = ?')

const send = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(data))
}

createServer((req, res) => {
  // Drop connections that stay open too long instead of leaving them stuck.
  req.setTimeout(10_000, () => req.destroy())

  if (req.method === 'GET' && req.url === '/api/notes') {
    try {
      return send(res, 200, listNotes.all())
    } catch (error) {
      console.error(error)
      return send(res, 500, { error: 'Could not list notes' })
    }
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

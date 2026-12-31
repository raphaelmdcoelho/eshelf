const TIMEOUT_MS = 8000
// Browsers cap the bodies of keepalive requests (the ones allowed to outlive their tab) at 64 KiB in all.
export const KEEPALIVE_MAX = 60_000

/**
 * The saving side of one open editor, free of React. `read()` gives what is on screen (with a `title`), `request(data)` the
 * { url, method, body } that stores it and `saved(json)` receives the server's answer.
 */
export function createAutosave({ read, request, saved = () => {}, onStatus = () => {} }) {
  const snapshot = () => JSON.stringify(read())
  let confirmed = snapshot() // what the server has
  let queued = confirmed // what was last handed over to be saved; null after a failure, so it is tried again
  let failed = false
  let queue = Promise.resolve()

  const unsaved = () => snapshot() !== confirmed || (queued !== null && queued !== confirmed)

  const send = async (options) => {
    const data = read()
    const sent = JSON.stringify(data)
    const { url, method, body } = request(data)
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), ...options })
    if (!res.ok) throw new Error(res.status)
    saved(await res.json())
    confirmed = sent
    failed = false
  }
  const fail = () => {
    queued = null
    failed = true
  }
  const fits = () => new TextEncoder().encode(JSON.stringify(request(read()).body)).length <= KEEPALIVE_MAX

  return {
    /** Saves what changed, one request at a time (so a first POST is answered before the next PUT). */
    save() {
      const next = snapshot()
      if (next === queued || !read().title.trim()) return queue
      queued = next
      return (queue = queue.then(async () => {
        onStatus('Saving…')
        try {
          await send({ signal: AbortSignal.timeout(TIMEOUT_MS) })
          onStatus('Saved.')
        } catch {
          fail()
          onStatus('Could not save.')
        }
      }))
    },
    /** Last attempt as the tab goes away: it can't wait in the queue, and only a small body is let through. */
    leave() {
      if (!unsaved() || !read().title.trim() || !fits()) return
      return send({ keepalive: true }).catch(fail)
    },
    /** True when closing now could lose work, so the person should be asked first. */
    atRisk: () => unsaved() && (failed || !read().title.trim() || !fits()),
    /** What is on screen needs no saving (it was stored some other way). */
    markSaved() {
      confirmed = queued = snapshot()
    },
  }
}

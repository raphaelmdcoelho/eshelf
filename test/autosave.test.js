import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAutosave, KEEPALIVE_MAX } from '../src/autosave.js'

// An editor on screen (`data`) and a fake network that records what is sent and answers as `net.answer` says.
function editor(t) {
  const data = { title: 'Subject', text: '' }
  const net = { sent: [], answer: async () => ({ ok: true, json: async () => ({ id: 1 }) }) }
  t.mock.method(globalThis, 'fetch', (url, options) => {
    net.sent.push({ url, ...options, body: JSON.parse(options.body) })
    return net.answer()
  })
  const saver = createAutosave({ read: () => ({ ...data }), request: (body) => ({ url: '/api/x', method: 'PUT', body }) })
  return { data, net, saver }
}
const offline = () => Promise.reject(new Error('offline'))

test('nothing is sent, and nothing is at risk, until something changes', async (t) => {
  const { net, saver } = editor(t)
  await saver.save()
  await saver.leave()
  assert.equal(net.sent.length, 0)
  assert.equal(saver.atRisk(), false)
})

test('closing the tab sends the last edit with keepalive, without asking', async (t) => {
  const { data, net, saver } = editor(t)
  data.text = 'typed just now'
  assert.equal(saver.atRisk(), false)
  await saver.leave()
  assert.equal(net.sent.length, 1)
  assert.equal(net.sent[0].keepalive, true)
  assert.equal(net.sent[0].body.text, 'typed just now')
})

test('closing while a save is still in flight sends it again with keepalive', async (t) => {
  const { data, net, saver } = editor(t)
  const answers = []
  net.answer = () => new Promise((done) => answers.push(() => done({ ok: true, json: async () => ({}) })))
  data.text = 'slow'
  const first = saver.save()
  await Promise.resolve()
  saver.leave()
  assert.deepEqual(net.sent.map((r) => !!r.keepalive), [false, true])
  answers.forEach((answer) => answer())
  await first
})

test('a body too large for keepalive asks before closing instead', async (t) => {
  const { data, net, saver } = editor(t)
  data.text = 'é'.repeat(KEEPALIVE_MAX / 2) // two bytes each
  await saver.leave()
  assert.equal(net.sent.length, 0)
  assert.equal(saver.atRisk(), true)
  await saver.save()
  assert.equal(saver.atRisk(), false)
})

test('a failed save is at risk and is retried', async (t) => {
  const { data, net, saver } = editor(t)
  const ok = net.answer
  net.answer = offline
  data.text = 'a'
  await saver.save()
  assert.equal(saver.atRisk(), true)
  net.answer = ok
  await saver.save()
  assert.equal(net.sent.length, 2)
  assert.equal(saver.atRisk(), false)
})

test('changes with a blank name cannot be saved, so closing asks first', async (t) => {
  const { data, net, saver } = editor(t)
  data.title = ' '
  await saver.save()
  await saver.leave()
  assert.equal(net.sent.length, 0)
  assert.equal(saver.atRisk(), true)
})

test('saves go out one at a time', async (t) => {
  const { data, net, saver } = editor(t)
  const answers = []
  net.answer = () => new Promise((done) => answers.push(() => done({ ok: true, json: async () => ({}) })))
  data.text = 'a'
  saver.save()
  await Promise.resolve()
  data.text = 'ab'
  const second = saver.save()
  assert.equal(net.sent.length, 1)
  answers[0]()
  await new Promise(setImmediate)
  assert.equal(net.sent.length, 2)
  answers[1]()
  await second
  assert.equal(saver.atRisk(), false)
})

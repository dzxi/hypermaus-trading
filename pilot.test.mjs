import test from 'node:test'
import assert from 'node:assert/strict'
import { generatePrivateKey } from 'viem/accounts'
import { venue } from './exchange.mjs'
import { demoStep, newPaper, decision, sizeEntry, validateLimits } from './src/pilot.js'

const limits = { cap: 500, loss: 25, slippage: 5, stop: 1 }
test('autopilot respects direction, cap and loss budget', () => {
  assert.throws(() => decision({ action: 'Long', reason: 'add' }, {}))
  assert.throws(() => decision({ action: 'Close', reason: 'exit' }, null))
  assert.throws(() => validateLimits({ ...limits, stop: 0 }))
  assert.throws(() => sizeEntry(limits, 98000, -1, 1000))
  assert.ok(sizeEntry(limits, 98000, 25, 1000) * 98000 <= 500)
  assert.ok(sizeEntry(limits, 98000, 1, 1000) * 98000 < 100)
})
test('demo opens, manages and flattens without reopening when paused', () => {
  let s = demoStep({ limits, book: newPaper(), tick: 0, prices: [98150, 98300], events: [] })
  assert.equal(s.position.side, 'Long')
  assert.ok(s.position.stop < s.position.entry)
  assert.equal(demoStep(s, true).running, false)
  for (let i = 0; i < 20; i++) s = demoStep({ ...s, paused: true })
  assert.equal(s.book.history.length, 1)
  assert.equal(s.running, false)
})
test('SDK signs a bounded BTC entry with a paired stop and reduce-only exit on mocked transport', async (t) => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (input, opts) => {
    const body = JSON.parse(opts?.body ?? (await input.text()))
    requests.push(body)
    return Response.json({
      status: 'ok',
      response: {
        type: 'order',
        data: { statuses: [{ filled: { totalSz: '0.001', avgPx: '98000', oid: 123 } }] },
      },
    })
  })
  const user = '0x' + '1'.repeat(40)
  const client = venue('Testnet', user, generatePrivateKey())
  await client.order('Long', 98000, 0.001, limits)
  await client.order('Close', 98000, 0.001, limits)
  assert.equal(requests[0].vaultAddress, user)
  assert.equal(requests[0].action.orders[0].t.limit.tif, 'Ioc')
  assert.equal(requests[0].action.orders[1].t.trigger.triggerPx, '97020')
  assert.equal(requests[0].action.orders[1].r, true)
  assert.equal(requests[1].action.orders[0].r, true)
  assert.equal(requests[1].action.orders.length, 1)
})

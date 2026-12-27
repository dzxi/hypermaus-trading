import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import {
  checkStops,
  openTrade,
  paperMarkets,
  paperPerformance,
  loadPaper,
  price,
  settle,
  seed,
  pnl,
  candles,
  intervals,
  liveAccount,
} from './src/desk.js'
import { messages } from './server.mjs'

const quotes = paperMarkets(0)
const ticket = { coin: 'HYPE', size: 10, side: 'Long', stop: 30 }
test('negative chart ticks format correctly and unavailable quotes cannot fill a trade', () => {
  assert.equal(price(-10), '-$10.00')
  assert.equal(price(NaN), '—')
  for (const mark of [-1, 0, Infinity, NaN]) {
    assert.throws(() =>
      openTrade(seed(0), [{ coin: 'HYPE', mark }], { ...ticket, side: 'Short', stop: 40 }, 1),
    )
  }
})
test('paper startup keeps good saves and leaves unreadable saves untouched', () => {
  const good = seed(10)
  assert.deepEqual(loadPaper(() => JSON.stringify(good)).book, good)
  assert.equal(loadPaper(() => null).warning, '')
  for (const read of [
    () => '{',
    () => '{"positions":null}',
    () => JSON.stringify({ ...good, positions: [{ ...good.positions[0], coin: 'missing' }] }),
    () => {
      throw Error('Storage unavailable')
    },
  ]) {
    const result = loadPaper(read)
    assert.ok(result.warning)
    assert.ok(Number.isFinite(paperPerformance(result.book, quotes, Date.now()).equity))
  }
})
test('review cannot mutate the paper book and stop fills only once', () => {
  const initial = seed(100)
  const b = openTrade(initial, quotes, ticket, 101)
  assert.equal(initial.positions.length, 3)
  assert.equal(b.positions.length, 4)
  assert.equal(b.cash, initial.cash)
  const moved = quotes.map((q) => (q.coin === 'HYPE' ? { ...q, mark: 29 } : q))
  const stopped = checkStops(b, moved, 102)
  assert.equal(stopped.positions.length, 3)
  assert.equal(stopped.history.length, initial.history.length + 1)
  assert.equal(stopped.cash, initial.cash - 36.8)
  assert.equal(stopped.events[0].trade.exit, 29)
  assert.equal(checkStops(stopped, moved, 103), stopped)
  assert.throws(() => settle(stopped, b.positions[0], 29, 104))
})
test('reject invalid orders and preserve equity when realizing a short', () => {
  const b = seed(0)
  for (const bad of [
    { size: -1 },
    { size: Infinity },
    { size: NaN },
    { size: 1e6 },
    { side: 'X' },
    { stop: 40 },
    { side: 'Short' },
    { coin: 'BTC' },
  ])
    assert.throws(() => openTrade(b, quotes, { ...ticket, ...bad }, 10))
  const p = b.positions[2]
  assert.equal(pnl(p, 180).toFixed(2), '399.50')
  assert.equal(settle(b, p, 180, 1).cash, b.cash + 399.5)
})
test('account value and daily P&L reconcile after closing and ageing', () => {
  const book = seed(0)
  const before = paperPerformance(book, quotes, 1)
  const closed = settle(book, book.positions[0], quotes[0].mark, 1)
  const after = paperPerformance(closed, quotes, 1)
  assert.ok(Math.abs(before.equity - after.equity) < 1e-8)
  assert.ok(Math.abs(before.day - after.day) < 1e-8)
  assert.ok(Math.abs(paperPerformance(closed, quotes, 90000000).day) < 1e-8)
})
test('chart bars are ordered and settle at the current mark', () => {
  for (const m of quotes)
    for (const [frame, step] of Object.entries(intervals)) {
      const data = candles(m, frame, Date.now())
      assert.equal(data.at(-1).close, m.mark)
      for (let i = 1; i < data.length; i++) {
        const b = data[i]
        assert.equal(b.time - data[i - 1].time, step)
        assert.equal(b.open, data[i - 1].close)
        assert.ok(b.low <= Math.min(b.open, b.close) && b.high >= Math.max(b.open, b.close))
      }
    }
})
test('read-only account maps short positions, orders, fills and daily P&L', async (t) => {
  const replies = {
    clearinghouseState: {
      marginSummary: { accountValue: '120' },
      assetPositions: [
        {
          position: {
            coin: 'BTC',
            entryPx: '64000',
            positionValue: '630',
            szi: '-0.01',
            unrealizedPnl: '10',
          },
        },
      ],
    },
    userFills: [
      {
        coin: 'BTC',
        dir: 'Open Short',
        side: 'A',
        sz: '0.01',
        px: '64000',
        closedPnl: '0',
        time: 21,
        fee: '0.02',
      },
    ],
    openOrders: [{ coin: 'BTC', side: 'B', sz: '0.01', limitPx: '62000', timestamp: 22 }],
    portfolio: [
      [
        'perpDay',
        {
          pnlHistory: [
            [0, '5'],
            [1, '25'],
          ],
          accountValueHistory: [
            [0, '100'],
            [1, '120'],
          ],
        },
      ],
    ],
  }
  t.mock.method(globalThis, 'fetch', async (url, { body }) => {
    assert.equal(url, 'https://api.hyperliquid-testnet.xyz/info')
    return Response.json(replies[JSON.parse(body).type])
  })
  const a = await liveAccount('Testnet', '0x' + '0'.repeat(40), new AbortController().signal)
  assert.equal(a.day, 20)
  assert.equal(a.equity, 120)
  assert.equal(a.positions[0].mark, 63000)
  assert.equal(a.positions[0].side, 'Short')
  assert.equal(a.orders[0].side, 'Buy')
  assert.equal(a.history[0].buy, false)
})
test('local feed includes task replies but excludes user input and tool activity', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hypermaus-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(
    join(dir, 'bots.json'),
    JSON.stringify([
      { name: 'Desk Lead', color: 'blue', id: 'a', threadId: 't', tasks: [{ threadId: 't2' }] },
    ]),
  )
  writeFileSync(join(dir, 'groups.json'), '[]')
  const db = new DatabaseSync(join(dir, 'messages.db'))
  db.exec(`CREATE TABLE messages(id,at,text,thread_id,json,role,kind);
  INSERT INTO messages VALUES(1,1,'brief','t2','{}','bot','text'),(2,2,'question','t','{}','user','text'),(3,3,'tool','t','{}','bot','activity')`)
  db.close()
  assert.deepEqual(messages(dir), [{ id: 1, at: 1, text: 'brief', bot: 'Desk Lead', color: 'blue' }])
})

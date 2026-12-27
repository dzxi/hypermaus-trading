import { messages, chat, conversations, history, deliver } from './server.mjs'
import { ladder, rank } from './src/planner.js'
import { Readable, PassThrough } from 'node:stream'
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

test('conversation history is scoped to the selected bot task and ordered oldest first', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hypermaus-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(
    join(dir, 'bots.json'),
    JSON.stringify([
      { id: 'a', name: 'Analyst', threadId: 'main', tasks: [{ threadId: 'task', title: 'BTC' }] },
    ]),
  )
  const db = new DatabaseSync(join(dir, 'messages.db'))
  db.exec(`CREATE TABLE messages(id,at,text,thread_id,json,role,kind);
    INSERT INTO messages VALUES
    (1,2,'reply','task','{}','bot','text'),(2,1,'question','task','{}','user','text'),
    (3,4,'other','main','{}','user','text'),(4,3,'tool','task','{}','bot','activity')`)
  db.close()
  assert.deepEqual(
    conversations(dir).map((c) => c.title),
    ['Main', 'BTC'],
  )
  assert.deepEqual(
    history(dir, 'task').map((r) => r.text),
    ['question', 'reply'],
  )
})

test('chat requires a local origin, existing bot/thread pair and bounded text', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hypermaus-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(
    join(dir, 'bots.json'),
    JSON.stringify([{ id: 'a', name: 'Desk Lead', threadId: 'main' }]),
  )
  const body = { id: 'a', thread: 'main', text: 'Check ETH', sendId: crypto.randomUUID() }
  const sent = []
  async function post(data, origin = 'http://localhost:4317', dispatch = (item) => sent.push(item)) {
    const req = Readable.from([Buffer.from(JSON.stringify(data))])
    req.method = 'POST'
    req.headers = { host: 'localhost:4317', origin, 'content-type': 'application/json' }
    return chat(req, (status) => status, dir, dispatch)
  }
  assert.equal(await post(body, 'https://example.org'), 403)
  assert.equal(await post({ ...body, thread: 'unknown' }), 404)
  assert.equal(await post({ ...body, id: 'other' }), 404)
  assert.equal(await post({ ...body, text: ' ' }), 400)
  assert.equal(await post({ ...body, text: 'x'.repeat(3001) }), 400)
  assert.equal(await post({ ...body, text: 'x'.repeat(17000) }), 413)
  assert.equal(
    await post(body, undefined, () => {
      throw Error()
    }),
    502,
  )
  assert.equal(await post(body), 200)
  assert.deepEqual(sent, [body])
})

test('bot text goes to stdin, retry ID and selected task go to CLI arguments', async () => {
  const text = '--task new\nHello & goodbye 🐭'
  const sendId = crypto.randomUUID()
  await deliver({ id: 'a', thread: 'task', text, sendId }, (file, args, options, done) => {
    assert.deepEqual(args.slice(4), ['--bot', 'a', '--task', 'task', '--send-id', sendId, '-'])
    assert.ok(!options.shell)
    const stdin = new PassThrough()
    let actual = ''
    stdin.setEncoding('utf8').on('data', (chunk) => {
      actual += chunk
    })
    stdin.on('end', () => {
      assert.equal(actual, text)
      done()
    })
    return { stdin }
  })
})

test('equal-size ladders budget stop loss and round-trip costs for either side', () => {
  const inputs = { start: 102, end: 98, count: 3, stop: 95, budget: 51, cost: 10, side: 'Long' }
  const long = ladder(inputs)
  assert.deepEqual(long.levels, [102, 100, 98])
  assert.equal(long.size, 10)
  assert.equal(long.friction, 1)
  const short = ladder({ ...inputs, start: 98, end: 102, stop: 105, side: 'Short' })
  assert.equal(short.size, long.size)
  assert.deepEqual(short.levels, [98, 100, 102])
  for (const invalid of [{ count: 1 }, { count: 3.5 }, { stop: 99 }, { budget: 0 }, { cost: NaN }])
    assert.equal(ladder({ ...inputs, ...invalid }), null)
})

test('scanner ranks negative funding and leaves unknowns last in both directions', () => {
  const rows = [{ funding: null }, { funding: -0.1 }, { funding: 0.1 }]
  assert.deepEqual(rank(rows, 'funding', true), [rows[2], rows[1], rows[0]])
  assert.deepEqual(rank(rows, 'funding', false), [rows[1], rows[2], rows[0]])
  assert.equal(rows[0].funding, null)
})

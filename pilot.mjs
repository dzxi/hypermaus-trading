import { venue } from './exchange.mjs'
import { decision, newPaper, paperFill, paperState, sizeEntry, validateLimits } from './src/pilot.js'
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { isSea } from 'node:sea'

const key = process.env.HYPERMAUS_AGENT_KEY
delete process.env.HYPERMAUS_AGENT_KEY
const user = process.env.HYPERMAUS_SUBACCOUNT
const network = process.env.HYPERMAUS_NETWORK
const configured = key && /^0x[0-9a-f]{40}$/i.test(user) && ['Testnet', 'Mainnet'].includes(network)
const state = {
  available: configured ? network : null,
  user: configured ? user : null,
  events: [],
  running: false,
}
// A SQLite write transaction excludes other desk processes until this session ends.
let lease
function release() {
  lease?.close()
  lease = undefined
}
function acquire() {
  if (lease) return
  const lock = new DatabaseSync(join(homedir(), '.hypermaus-pilot-lock.db'))
  try {
    lock.exec('BEGIN IMMEDIATE')
    lease = lock
  } catch {
    lock.close()
    throw Error('Another execution service is active.')
  }
}
let api,
  book,
  db,
  busy = false,
  thinking = false,
  next = 0,
  epoch = 0
function record(action, reason) {
  const event = { at: Date.now(), action, reason }
  state.events = [event, ...state.events].slice(0, 80)
  try {
    db.prepare('INSERT INTO journal VALUES(?,?,?)').run(event.at, state.mode, JSON.stringify(event))
  } catch {
    state.paused = true
    state.events.unshift({
      at: Date.now(),
      action: 'Alert',
      reason: 'Journal write failed. Entries paused.',
    })
  }
}
function ask(bot, prompt) {
  const cli =
    process.env.HYPERMAUS_CLI ||
    join(
      process.env.LOCALAPPDATA || homedir(),
      'Programs',
      'openmausbot',
      'resources',
      'server',
      'openmausbot.js',
    )
  return new Promise((resolve, reject) => {
    const child = execFile(
      isSea() ? 'node.exe' : process.execPath,
      [
        cli,
        'run',
        '--port',
        process.env.HYPERMAUS_BOT_PORT || '8799',
        '--bot',
        bot,
        '--task',
        'new',
        '--json',
        '--timeout',
        '45s',
        '--on-timeout',
        'stop',
        '-',
      ],
      { timeout: 55000, windowsHide: true },
      (error, out) => {
        try {
          const result = JSON.parse(out)
          if (error || result.state !== 'completed') throw Error()
          resolve(JSON.parse(result.reply.text))
        } catch {
          reject(Error('Check OpenMausBot sign-in and JSON replies.'))
        }
      },
    )
    child.stdin.on('error', reject)
    child.stdin.end(
      'Analysis only. Do not use tools or place orders. Reply with one JSON object only. ' + prompt,
    )
  })
}
async function sync() {
  const data = await api.snapshot()
  const view = book ? paperState(book, data.mark) : data
  const day = new Date().toISOString().slice(0, 10)
  const id = [state.mode, user, day].join('/')
  if (!book) {
    db.prepare('INSERT OR IGNORE INTO baseline VALUES(?,?)').run(id, view.equity)
    view.profit = view.equity - db.prepare('SELECT equity FROM baseline WHERE id=?').get(id).equity
    if (view.position) {
      const p = view.position
      const stop = view.orders.find(
        (o) =>
          o.reduceOnly &&
          o.orderType === 'Stop Market' &&
          o.side === (p.side === 'Long' ? 'A' : 'B') &&
          +o.sz >= p.size,
      )
      p.stop = stop ? +stop.triggerPx : null
    }
  }
  Object.assign(state, view, {
    position: view.position || null,
    prices: [...state.prices, data.mark].slice(-40),
  })
}
async function fill(action) {
  const { position, mark, limits } = state
  if (book) {
    book = paperFill(book, action, mark, limits)
    record(action, 'Paper fill $' + book.price.toFixed(2) + ' · fee $' + book.fee.toFixed(3))
  } else {
    const size = position?.size ?? sizeEntry(limits, mark, limits.loss + state.profit, state.equity)
    record('Submit', action + ' ' + size + ' BTC at mark ' + mark)
    if (!position && state.paused) return
    try {
      const result = await api.order(
        action === 'Close' && position.side === 'Short' ? 'Cover' : action,
        mark,
        size,
        limits,
      )
      record(action, result.totalSz + ' BTC at $' + result.avgPx + ' · order ' + result.oid)
    } catch {
      state.paused = true
      record('Alert', 'Order status uncertain. Check exchange fills before rearming.')
    }
  }
  await sync()
  if (action === 'Close' && state.position) throw Error('Position still open. Check exchange.')
}
async function review(snapshot, version) {
  thinking = true
  try {
    const proposal = decision(
      await ask(
        state.strategist,
        'Decide for BTC-PERP. Return {"action":"Long|Short|Close|Hold","reason":"brief rationale"}. Use Close or Hold if invested. ' +
          JSON.stringify(snapshot),
      ),
      snapshot.position,
    )
    if (version !== epoch) return
    record('Strategist', proposal.action + ' · ' + proposal.reason)
    if (proposal.action === 'Hold') return
    if (proposal.action !== 'Close') {
      const size = sizeEntry(
        snapshot.limits,
        snapshot.mark,
        snapshot.limits.loss + snapshot.profit,
        snapshot.equity,
      )
      const vote = await ask(
        state.risk,
        'Assess BTC entry. Return {"approve":true,"reason":"brief rationale"} or veto with false. ' +
          JSON.stringify({ snapshot, proposal, sizeBTC: size }),
      )
      if (version !== epoch) return
      const approved = vote.approve === true && typeof vote.reason === 'string' && vote.reason.trim()
      record(approved ? 'Approved' : 'Veto', String(vote.reason).slice(0, 300))
      if (!approved) return
    }
    state.intent = { action: proposal.action, at: snapshot.at, mark: snapshot.mark }
  } catch {
    if (version === epoch)
      record('Veto', 'Missing or invalid bot reply. Check CLI sign-in and role instructions.')
  } finally {
    thinking = false
  }
}
async function tick() {
  if (!state.running || busy) return
  busy = true
  try {
    await sync()
    const { position: p, limits, mark, profit, mode } = state
    const unsafe = p && (!p.stop || (p.side === 'Long' ? mark <= p.stop : mark >= p.stop))
    if (unsafe || profit <= -limits.loss || state.flatten) {
      state.paused = true
      epoch++
      state.intent = null
      record(
        'Risk',
        state.flatten ? 'Flatten requested' : unsafe ? 'Stop reached or missing' : 'Loss limit reached',
      )
      if (p) await fill('Close')
      state.flatten = false
    } else if (state.intent) {
      const { action, at, mark: reference } = state.intent
      state.intent = null
      if (
        Date.now() - at > 120000 ||
        !!p !== (action === 'Close') ||
        (!p &&
          (state.paused ||
            state.orders.length ||
            Math.abs(mark / reference - 1) > limits.slippage / 10000))
      )
        record('Expired', 'Position, price or entry permission changed.')
      else await fill(action)
    } else if (!thinking && Date.now() >= next && (!state.paused || p)) {
      next = Date.now() + 120000
      void review(
        {
          mode,
          mark,
          position: p,
          limits,
          profit,
          equity: state.equity,
          prices: state.prices,
          at: Date.now(),
          funding: state.funding,
          openInterest: state.openInterest,
          previousDay: state.previousDay,
        },
        epoch,
      )
    }
    if (!book && !state.position && state.orders.length) {
      state.paused = true
      await api.cancel(state.orders)
      record('Cancel', 'Canceled residual BTC orders while flat.')
    }
    if (!book && state.position && !state.position.stop) {
      state.paused = true
      record('Risk', 'Unprotected fill. Attempting reduce-only exit.')
      await fill('Close')
    }
    if (state.paused && !state.position && !state.flatten) state.running = false
  } catch {
    state.paused = true
    state.running = false
    state.flatten = false
    epoch++
    record(
      'Alert',
      'Stopped. Check exchange positions, stops, balance and connectivity before rearming.',
    )
  } finally {
    busy = false
    if (!state.running) release()
  }
}
setInterval(tick, 5000).unref()

export async function pilot(req, send, bots) {
  const reply = () => send(200, JSON.stringify({ ...state, thinking, busy }), 'application/json')
  if (req.method === 'GET') return reply()
  if (
    req.method !== 'POST' ||
    req.headers.origin !== 'http://' + req.headers.host ||
    req.headers['content-type'] !== 'application/json'
  )
    return send(403)
  let raw = ''
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 2048) return send(413)
  }
  try {
    const { action, mode, limits, confirm } = JSON.parse(raw)
    if (action === 'pause' || action === 'flatten') {
      if (!api || mode !== state.mode || (!state.running && !state.position))
        return send(409, 'Refresh session status.')
      acquire()
      epoch++
      state.intent = null
      state.paused = true
      if (action === 'flatten') {
        state.flatten = true
        state.running = true
      }
      record('Operator', action)
      void tick()
      return reply()
    }
    if (action !== 'arm' || busy || state.running || thinking)
      return send(409, 'Wait for the previous session to stop.')
    validateLimits(limits)
    if (mode !== 'Paper' && (!configured || mode !== network || confirm !== mode + ' ' + user))
      return send(400, 'Check network and dedicated subaccount.')
    const roles = bots()
    function role(name) {
      const ids = [...new Set(roles.filter((b) => b.name === name).map((b) => b.id))]
      if (ids.length !== 1) throw Error()
      return ids[0]
    }
    const strategist = role('Strategist'),
      risk = role('Risk Manager')
    db ??= new DatabaseSync(join(homedir(), '.hypermaus-pilot.db'))
    db.exec(
      'CREATE TABLE IF NOT EXISTS baseline(id TEXT PRIMARY KEY,equity REAL); CREATE TABLE IF NOT EXISTS journal(at INTEGER,mode TEXT,event TEXT)',
    )
    const client = venue(mode, user, mode === 'Paper' ? null : key)
    busy = true
    try {
      acquire()
      const initial = await client.snapshot()
      if (initial.position || initial.orders?.length)
        return send(409, 'Start with a flat, dedicated subaccount and zero open orders.')
      api = client
      book = mode === 'Paper' ? newPaper() : null
      epoch++
      next = 0
      Object.assign(state, {
        mode,
        limits,
        strategist,
        risk,
        prices: [],
        events: [],
        running: true,
        paused: false,
        flatten: false,
        intent: null,
        orders: [],
        position: null,
        profit: 0,
        mark: initial.mark,
      })
      record('Armed', mode + ' · BTC-PERP · ' + JSON.stringify(limits))
    } finally {
      busy = false
      if (!state.running) release()
    }
    void tick()
    return reply()
  } catch {
    return send(
      400,
      'Check limits, installed Strategist and Risk Manager, exchange access and account configuration.',
    )
  }
}

export const intervals = { '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1d': 86400 }
export const usd = (n, d = 2) =>
  n == null
    ? '—'
    : n.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: d,
        maximumFractionDigits: d,
      })
export const digits = (n) =>
  Math.abs(n) >= 10 ? 2 : Math.min(12, Math.max(4, 4 - Math.floor(Math.log10(Math.abs(n) || 1))))
export const price = (n) => (Number.isFinite(n) ? usd(n, digits(n)) : '—')
export const signed = (n) => (n == null ? '—' : (n >= 0 ? '+' : '−') + usd(Math.abs(n)))
export const pct = (n) => (n == null ? '—' : (n >= 0 ? '+' : '') + n.toFixed(2) + '%')
export const compact = (n) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(n)
export const pnl = (p, mark) => (mark - p.entry) * p.size * (p.side === 'Long' ? 1 : -1)
export const hour = 3600000
const specs = [
  ['BTC', 'Bitcoin', 98432.6, 2.38, 2.84e9, 0.0012],
  ['ETH', 'Ethereum', 3642.18, 1.56, 1.63e9, 0.0021],
  ['SOL', 'Solana', 186.42, -2.14, 8.14e8, -0.0008],
  ['HYPE', 'Hyperliquid', 32.68, 4.2, 3.02e8, 0.0031],
  ['XRP', 'Ripple', 2.3415, 1.72, 2.13e8, 0.001],
  ['DOGE', 'Dogecoin', 0.3146, -3.14, 1.84e8, 0.0003],
  ['AVAX', 'Avalanche', 41.21, 2.67, 74e6, 0.0034],
  ['LINK', 'Chainlink', 24.36, 1.26, 60e6, 0.0025],
]
export function paperMarkets(tick) {
  return specs.map(([coin, name, base, change, volume, funding], i) => ({
    coin,
    name,
    base,
    change,
    volume,
    funding,
    mark: +(base * (1 + 0.0003 * Math.sin(tick * 0.56 + i) * Math.sin(tick * 0.27))).toFixed(
      digits(base),
    ),
  }))
}
export function seed(now) {
  const positions = [
    { coin: 'BTC', size: 0.42, entry: 96840, stop: 95320, side: 'Long', at: now - 19 * hour },
    { coin: 'ETH', size: 4.5, entry: 3564.2, stop: 3490, side: 'Long', at: now - 8 * hour },
    { coin: 'SOL', size: 85, entry: 184.7, stop: 191, side: 'Short', at: now - 4 * hour },
  ]
  const results = [
    342.16, 210, -97, 180, 92, -113, 134, 240, -76, 218, -106, 87, 325, -128, 154, 79, -45, 84, -73, 163,
  ]
  const history = results.map((profit, i) => {
    const { coin, size, entry, side } = positions[i % 3]
    return {
      coin,
      size,
      entry,
      side,
      profit,
      exit: entry + (profit / size) * (side === 'Long' ? 1 : -1),
      at: now - (2 + i * 4) * hour,
    }
  })
  return {
    now,
    positions,
    history,
    cash: 123682.14,
    events: [
      {
        bot: 'Market Analyst',
        text: 'BTC broke above $98,200 with rising volume. Watching the next resistance at $99,000.',
        at: now - 45000,
        coin: 'BTC',
      },
      {
        bot: 'Risk Manager',
        text: 'Portfolio exposure is within limits. All 3 positions have protective stops in place.',
        at: now - 4 * 60000,
      },
      {
        bot: 'Execution Trader',
        text: 'Take-profit filled on BTC-PERP.',
        at: history[0].at,
        trade: history[0],
        coin: 'BTC',
      },
      {
        bot: 'Strategist',
        text: 'ETH momentum is building on the 1h chart. Monitoring for a retest of $3,600.',
        at: now - 3 * hour,
        coin: 'ETH',
      },
      {
        bot: 'Execution Trader',
        text: 'Opened a short position on SOL-PERP.',
        at: positions[2].at,
        trade: positions[2],
        coin: 'SOL',
      },
      {
        bot: 'Desk Lead',
        text: 'Morning review complete. Tracking BTC, ETH and SOL for the next session.',
        at: now - 5 * hour,
      },
      {
        bot: 'Research Analyst',
        text: 'Added the weekly funding report to the desk review.',
        at: now - 7 * hour,
      },
      {
        bot: 'Trade Reviewer',
        text: 'Last session reconciled. Review closed trades in History.',
        at: now - 11 * hour,
      },
    ],
  }
}
export function loadPaper(read) {
  try {
    const raw = read()
    if (raw == null) return { book: seed(Date.now()), warning: '' }
    const book = JSON.parse(raw)
    const known = (p) => specs.some(([coin]) => coin === p.coin)
    if (
      Number.isFinite(book.cash) &&
      book.positions.every(
        (p) =>
          known(p) &&
          [p.size, p.entry, p.stop].every((n) => Number.isFinite(n) && n > 0) &&
          ['Long', 'Short'].includes(p.side),
      ) &&
      book.history.every((p) => known(p) && Number.isFinite(p.profit) && Number.isFinite(p.exit)) &&
      book.events.every((e) => typeof e.text === 'string' && typeof e.bot === 'string')
    )
      return { book, warning: '' }
  } catch {
    // Browser storage can be blocked or contain a partial save.
  }
  return {
    book: seed(Date.now()),
    warning:
      'Could not read the saved portfolio. Using a temporary paper account. Changes last until reload.',
  }
}
export function paperPerformance(book, markets, now) {
  const prices = new Map(markets.map((m) => [m.coin, m.mark]))
  const positions = book.positions.map((p) => ({
    ...p,
    mark: prices.get(p.coin),
    profit: pnl(p, prices.get(p.coin)),
  }))
  const orders = positions.map((p) => ({
    ...p,
    side: p.side === 'Long' ? 'Sell stop' : 'Buy stop',
    limit: p.stop,
  }))
  const open = positions.reduce((s, p) => s + p.profit, 0),
    equity = book.cash + open
  const cutoff = now - 24 * hour
  const baseline = book.history.filter((p) => p.at > cutoff).reduce((s, p) => s - p.profit, book.cash)
  const held = [...positions, ...book.history.filter((p) => p.at > cutoff && p.opened <= cutoff)]
  const prior = held.reduce(
    (sum, p) =>
      (p.opened ?? p.at) <= cutoff ? sum + pnl(p, markets.find((m) => m.coin === p.coin).base) : sum,
    0,
  )
  const day = equity - baseline - prior
  // The practice account has no exchange equity curve. Interpolate between its daily totals.
  const make = (end, start, offset) =>
    Array.from({ length: 54 }, (_, i) => {
      const x = i / 53
      return (
        start +
        (end - start) *
          (x +
            Math.sin(Math.PI * x) *
              (0.18 * Math.sin(i * 0.32 + offset) +
                0.12 * Math.sin(i * 3.8) +
                0.07 * Math.cos(i * 1.5 + offset)))
      )
    })
  let wins = 0
  const rates = book.history
    .filter((p) => p.profit !== 0)
    .reverse()
    .map((p, i) => {
      if (p.profit > 0) wins++
      return (wins / (i + 1)) * 100
    })
  return {
    positions,
    orders,
    history: book.history,
    equity,
    day,
    rates,
    balance: make(equity, equity - day, 1),
    points: make(day, 0, 3),
    openSeries: make(open, 0, 6),
  }
}
export function settle(book, trade, mark, at, reason = 'Closed') {
  if (!book.positions.includes(trade) || !Number.isFinite(mark) || mark <= 0)
    throw Error('Invalid paper close.')
  const profit = pnl(trade, mark),
    closed = { ...trade, opened: trade.at, profit, exit: mark, at }
  return {
    ...book,
    cash: book.cash + profit,
    positions: book.positions.filter((p) => p !== trade),
    history: [closed, ...book.history],
    events: [
      {
        bot: 'Execution Trader',
        text: reason + ' ' + trade.coin + '-PERP.',
        at,
        trade: closed,
        coin: trade.coin,
      },
      ...book.events,
    ],
  }
}
export function openTrade(book, markets, ticket, at) {
  const { coin, side, size, stop } = ticket,
    entry = markets.find((m) => m.coin === coin)?.mark
  if (
    !Number.isFinite(entry) ||
    entry <= 0 ||
    !['Long', 'Short'].includes(side) ||
    !Number.isFinite(size) ||
    size <= 0 ||
    !Number.isFinite(stop) ||
    stop <= 0 ||
    (side === 'Long' ? stop >= entry : stop <= entry)
  )
    throw Error('Set a positive size and a stop on the loss side of entry.')
  if (book.positions.some((p) => p.coin === coin))
    throw Error('Close the existing ' + coin + ' position first.')
  const used = book.positions.reduce((a, p) => a + p.size * p.entry, 0)
  if (size * entry > book.cash - used) throw Error('Not enough available paper cash.')
  const trade = { coin, side, size, stop, entry, at }
  return {
    ...book,
    positions: [trade, ...book.positions],
    events: [
      {
        bot: 'Execution Trader',
        text: 'Opened ' + coin + '-PERP with a protective stop.',
        at,
        coin,
        trade,
      },
      ...book.events,
    ],
  }
}
export function checkStops(book, markets, at) {
  for (const p of book.positions) {
    const mark = markets.find((m) => m.coin === p.coin)?.mark
    if (!Number.isFinite(mark) || mark <= 0) continue
    if (p.side === 'Long' ? mark <= p.stop : mark >= p.stop)
      book = settle(book, p, mark, at, 'Stop triggered on')
  }
  return book
}

// A repeatable practice tape. All intervals finish at the same simulated quote.
export function candles(m, interval, now) {
  const step = intervals[interval],
    end = Math.floor(now / 1000 / step) * step
  const path = [
    -3.7, -3.1, -3.5, -2.1, -1.7, -2.45, -2.1, -3.35, -3.7, -2.95, -3.15, -2.5, -1.3, -1.85, -0.9, -0.35,
    -1.1, -1.75, -1.36, -2.32, -1.84, -0.48, -0.69, 0.24, 0.52, -0.16, -0.92, -0.45, -0.86, -0.32, 0,
  ]
  let n = interval.charCodeAt(0) + m.coin.charCodeAt(0) * 71
  const random = () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296
  const value = (i) => {
    const x = i / 4,
      j = Math.floor(x),
      f = x - j
    const shape = path[j] * (1 - f) + (path[j + 1] || 0) * f
    const swing = interval === '1h' ? 1 : Math.pow(step / 3600, 0.38)
    return m.base * (1 + ((shape + (random() - 0.5) * 0.62) * swing * (m.change < 0 ? -1 : 1)) / 100)
  }
  let close = value(0)
  return Array.from({ length: 120 }, (_, i) => {
    const open = close
    close = i === 119 ? m.mark : value(i + 1)
    const wick = m.base * 0.0036 * Math.pow(step / 3600, 0.38)
    return {
      time: end - (119 - i) * step,
      open,
      close,
      high: Math.max(open, close) + wick * random(),
      low: Math.min(open, close) - wick * random(),
      volume: (random() * 0.75 + Math.abs(close - open) / wick) * 100,
    }
  })
}
export async function info(network, body, signal) {
  const base =
    network === 'Testnet' ? 'https://api.hyperliquid-testnet.xyz' : 'https://api.hyperliquid.xyz'
  const response = await fetch(base + '/info', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  })
  if (!response.ok) throw Error('Hyperliquid returned ' + response.status)
  return response.json()
}
export async function liveAccount(network, user, signal) {
  const [state, orders, fills, portfolio] = await Promise.all(
    ['clearinghouseState', 'openOrders', 'userFills', 'portfolio'].map((type) =>
      info(network, { type, user }, signal),
    ),
  )
  const series = portfolio.find(([key]) => key === 'perpDay')?.[1]
  const points = series?.pnlHistory.map((p) => +p[1]) || []
  const positions = state.assetPositions.map(({ position: p }) => ({
    coin: p.coin,
    side: +p.szi > 0 ? 'Long' : 'Short',
    entry: +p.entryPx,
    size: Math.abs(+p.szi),
    profit: +p.unrealizedPnl,
    mark: Math.abs(+p.positionValue / +p.szi),
  }))
  const perp = (f) => !f.coin.startsWith('@') && !f.coin.includes('/') && !f.coin.includes(':')
  const history = fills.filter(perp).map((f) => ({
    coin: f.coin,
    side: f.dir,
    buy: f.side === 'B',
    size: +f.sz,
    exit: +f.px,
    profit: +f.closedPnl,
    fee: +f.fee,
    at: f.time,
  }))
  const equity = +state.marginSummary.accountValue
  return {
    positions,
    history,
    orders: orders.filter(perp).map((o) => ({
      coin: o.coin,
      side: o.side === 'B' ? 'Buy' : 'Sell',
      size: +o.sz,
      limit: +o.limitPx,
      at: o.timestamp,
    })),
    equity,
    day: points.length > 1 ? points.at(-1) - points[0] : null,
    points,
    balance: series?.accountValueHistory.map((p) => +p[1]) || [],
  }
}

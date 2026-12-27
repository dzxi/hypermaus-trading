import { openTrade, settle, pnl } from './desk.js'

export function validateLimits({ cap, loss, stop, slippage }) {
  if (
    ![cap, loss, stop, slippage].every((n) => Number.isFinite(n) && n > 0) ||
    stop > 20 ||
    slippage > 100 ||
    cap < 15
  )
    throw Error(
      'Enter a cap of at least $15, a positive loss limit, stop up to 20% and slippage up to 100 bps.',
    )
}

export function sizeEntry(limits, mark, remaining, equity) {
  validateLimits(limits)
  const cost = limits.slippage / 10000
  const risk = limits.stop / 100 + 2 * cost + 0.002
  const dollars = Math.min(limits.cap, remaining / risk, equity * 0.95)
  const size = Math.floor((dollars / (mark * (1 + cost))) * 1e5) / 1e5
  if (!Number.isFinite(size) || size * mark < 12 || mark <= 0)
    throw Error('Available risk or balance is too low for a BTC order.')
  return size
}

export function decision(value, position) {
  const allowed = position ? ['Hold', 'Close'] : ['Long', 'Short', 'Hold']
  if (!allowed.includes(value?.action) || typeof value.reason !== 'string' || !value.reason.trim())
    throw Error('Invalid decision for the current position.')
  return { action: value.action, reason: value.reason.slice(0, 400) }
}

export function newPaper() {
  return { cash: 10000, positions: [], history: [], events: [] }
}

export function paperFill(book, action, mark, limits) {
  const position = book.positions[0]
  const buying = action === 'Long' || (action === 'Close' && position?.side === 'Short')
  const price = mark * (1 + ((buying ? 1 : -1) * limits.slippage) / 10000)
  const at = Date.now()
  const size = position?.size ?? sizeEntry(limits, mark, limits.loss + book.cash - 10000, book.cash)
  const fee = price * size * 0.00045
  const result =
    action === 'Close'
      ? settle(book, position, price, at)
      : openTrade(
          book,
          [{ coin: 'BTC', mark: price }],
          {
            coin: 'BTC',
            side: action,
            size,
            stop: price * (1 + ((buying ? -1 : 1) * limits.stop) / 100),
          },
          at,
        )
  return { ...result, cash: result.cash - fee, events: result.events.slice(0, 1), fee, price }
}

export function paperState(book, mark) {
  const position = book.positions[0]
  const equity = book.cash + (position ? pnl(position, mark) : 0)
  return { position, mark, equity, profit: equity - 10000 }
}

export function demoStep(state, forceClose = false) {
  const tick = state.tick + 1
  const mark = forceClose
    ? state.mark
    : Math.round(98400 + 460 * Math.sin(tick / 3) + 130 * Math.sin(tick * 0.87))
  const prices = [...state.prices, mark].slice(-40)
  const delta = mark - prices.at(-3)
  let book = state.book
  const { position, profit } = paperState(book, mark)
  const stopped = position && (position.side === 'Long' ? mark <= position.stop : mark >= position.stop)
  const blocked = profit <= -state.limits.loss
  const pause = forceClose || blocked || state.paused
  let action = 'Hold',
    reason = 'Waiting for stronger momentum.'
  if (
    position &&
    (forceClose || blocked || stopped || delta * (position.side === 'Long' ? 1 : -1) < -60)
  ) {
    action = 'Close'
    reason = forceClose
      ? 'Operator flatten'
      : blocked
        ? 'Loss limit reached'
        : stopped
          ? 'Stop triggered'
          : 'Momentum reversed.'
  } else if (position) reason = 'Trend intact. Keeping the protective stop.'
  else if (!pause && Math.abs(delta) > 90) {
    action = delta > 0 ? 'Long' : 'Short'
    reason = 'Two-tick move ' + (delta > 0 ? '+' : '') + delta + ' USD.'
  } else if (pause) reason = 'Entries paused.'
  let paused = pause
  if (action !== 'Hold') {
    try {
      book = paperFill(book, action, mark, state.limits)
      reason += ' Filled at $' + book.price.toFixed(2) + ' · fee $' + book.fee.toFixed(3)
    } catch (e) {
      paused = true
      action = 'Veto'
      reason = e.message
    }
  }
  const event = { at: Date.now(), action, reason }
  return {
    ...state,
    ...paperState(book, mark),
    prices,
    tick,
    book,
    paused,
    running: !paused || !!book.positions.length,
    events: [event, ...state.events].slice(0, 80),
  }
}

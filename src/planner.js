export function ladder({ start, end, count, stop, budget, cost, side }) {
  const direction = side === 'Long' ? 1 : -1
  if (
    ![start, end, stop, budget].every((n) => Number.isFinite(n) && n > 0) ||
    !Number.isInteger(count) ||
    count < 2 ||
    count > 10 ||
    !Number.isFinite(cost) ||
    cost < 0 ||
    cost >= 10000 ||
    direction * (start - end) <= 0 ||
    direction * (end - stop) <= 0
  )
    return null
  const average = (start + end) / 2
  const perUnit = Math.abs(average - stop) + (average * cost) / 10000
  const size = budget / perUnit
  const notional = size * average
  if (![size, notional].every((n) => Number.isFinite(n) && n > 0)) return null
  return {
    average,
    size,
    notional,
    friction: (notional * cost) / 10000,
    levels: Array.from({ length: count }, (_, i) => start + ((end - start) * i) / (count - 1)),
  }
}

export function rank(markets, key, descending) {
  return [...markets].sort((a, b) => {
    if (!Number.isFinite(a[key])) return Number.isFinite(b[key]) ? 1 : 0
    if (!Number.isFinite(b[key])) return -1
    return (a[key] - b[key]) * (descending ? -1 : 1)
  })
}

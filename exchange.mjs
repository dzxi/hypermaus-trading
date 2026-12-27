import { ExchangeClient, HttpTransport, InfoClient } from '@nktkas/hyperliquid'
import { privateKeyToAccount } from 'viem/accounts'
import { randomBytes } from 'node:crypto'

export function venue(network, user, key) {
  const transport = new HttpTransport({ isTestnet: network === 'Testnet', timeout: 7000 })
  const info = new InfoClient({ transport })
  const exchange = key
    ? new ExchangeClient({
        transport,
        wallet: privateKeyToAccount(key),
        defaultVaultAddress: user,
        defaultExpiresAfter: () => Date.now() + 10000,
      })
    : null
  async function snapshot() {
    const [[meta, contexts], account, orders] = await Promise.all([
      info.metaAndAssetCtxs(),
      exchange && info.clearinghouseState({ user }),
      exchange && info.frontendOpenOrders({ user }),
    ])
    if (meta.universe[0].name !== 'BTC' || meta.universe[0].szDecimals !== 5)
      throw Error('Check BTC market metadata.')
    const ctx = contexts[0],
      mark = Number(ctx.markPx)
    if (!(mark > 0 && Number.isFinite(mark))) throw Error('Missing BTC mark.')
    const market = {
      mark,
      funding: ctx.funding,
      openInterest: ctx.openInterest,
      previousDay: ctx.prevDayPx,
    }
    if (!exchange) return market
    const positions = account.assetPositions.map((p) => p.position)
    if (positions.some((p) => p.coin !== 'BTC') || orders.some((o) => o.coin !== 'BTC'))
      throw Error('Use a dedicated BTC subaccount.')
    const p = positions[0]
    const position = p
      ? { side: +p.szi > 0 ? 'Long' : 'Short', size: Math.abs(+p.szi), entry: +p.entryPx }
      : null
    const equity = Number(account.marginSummary.accountValue)
    if (!Number.isFinite(equity)) throw Error('Account value unavailable.')
    return { ...market, position, equity, orders }
  }
  async function order(action, mark, size, limits) {
    const buy = action === 'Long' || action === 'Cover'
    const closing = action === 'Close' || action === 'Cover'
    const bound = mark * (1 + ((buy ? 1 : -1) * limits.slippage) / 10000)
    const price = String(buy ? Math.floor(bound) : Math.ceil(bound))
    const entry = {
      a: 0,
      b: buy,
      p: price,
      s: String(size),
      r: closing,
      t: { limit: { tif: 'Ioc' } },
      c: '0x' + randomBytes(16).toString('hex'),
    }
    const orders = [entry]
    if (!closing) {
      const triggerPx = String(Math.round(mark * (1 + ((buy ? -1 : 1) * limits.stop) / 100)))
      if (+triggerPx === mark) throw Error('Stop too close to market.')
      orders.push({
        a: 0,
        b: !buy,
        p: triggerPx,
        s: String(size),
        r: true,
        t: { trigger: { triggerPx, isMarket: true, tpsl: 'sl' } },
      })
    }
    const response = await exchange.order({ orders, grouping: closing ? 'na' : 'normalTpsl' })
    const fill = response.response.data.statuses[0].filled
    if (!fill) throw Error('Fill unconfirmed.')
    return fill
  }
  async function cancel(orders) {
    if (orders.length) await exchange.cancel({ cancels: orders.map((o) => ({ a: 0, o: o.oid })) })
  }
  return { snapshot, order, cancel }
}

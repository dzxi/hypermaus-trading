import { useState, useEffect, useMemo } from 'react'
import {
  info,
  intervals,
  liveAccount,
  checkStops,
  paperMarkets,
  loadPaper,
  paperPerformance,
  candles,
} from './desk'

const empty = { positions: [], orders: [], history: [], points: [], balance: [] }
const storage = 'hypermaus-paper-v1'
const getBook = () => loadPaper(() => localStorage.getItem(storage))
function usePaper(active) {
  const [initial] = useState(getBook),
    [book, update] = useState(initial.book),
    [tick, setTick] = useState(0),
    [warning, warn] = useState(initial.warning)
  useEffect(() => {
    if (warning) return
    try {
      localStorage.setItem(storage, JSON.stringify(book))
    } catch {
      warn('Browser storage full. New paper trades may be lost on reload.')
    }
  }, [book, warning])
  useEffect(() => {
    const sync = (e) => {
      if (e.key !== storage) return
      const saved = getBook()
      warn(saved.warning)
      if (!saved.warning) update(saved.book)
    }
    window.addEventListener('storage', sync)
    const timer = setInterval(() => setTick((t) => t + 1), 4000)
    return () => {
      clearInterval(timer)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const markets = useMemo(() => paperMarkets(tick), [tick])
  useEffect(() => {
    if (active) update((b) => checkStops(b, markets, Date.now()))
  }, [markets, active])
  const account = useMemo(() => paperPerformance(book, markets, Date.now()), [book, markets])
  return { book, update, account, markets, warning }
}
function usePoll(key, fetcher, period = 15000) {
  const [state, set] = useState({})
  useEffect(() => {
    if (!key) {
      set({})
      return
    }
    const controller = new AbortController()
    let timer
    async function load() {
      try {
        const data = await fetcher(controller.signal)
        if (!controller.signal.aborted) set({ key, data, at: Date.now() })
      } catch (error) {
        if (!controller.signal.aborted) set({ key, error: error.message || 'Request failed' })
      }
      if (!controller.signal.aborted) timer = setTimeout(load, period)
    }
    load()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [key])
  return key && state.key === key ? state : {}
}
export function useDesk(network, user, coin, frame, code) {
  const paper = network === 'Paper',
    sim = usePaper(paper)
  const market = usePoll(!paper && network, async (signal) => {
    const [meta, ctx] = await info(network, { type: 'metaAndAssetCtxs' }, signal)
    return meta.universe
      .map(({ name, isDelisted }, i) => {
        const c = ctx[i]
        if (isDelisted || !c || !Number.isFinite(+c.markPx) || +c.markPx <= 0) return null
        return {
          coin: name,
          volume: +c.dayNtlVlm,
          funding: c.funding == null ? null : +c.funding * 100,
          oi: c.openInterest == null ? null : +c.openInterest * +c.markPx,
          change: +c.prevDayPx > 0 ? (+c.markPx / +c.prevDayPx - 1) * 100 : null,
          mark: +c.markPx,
        }
      })
      .filter(Boolean)
      .sort((a, b) => b.volume - a.volume)
  })
  const wallet = usePoll(
    !paper && user && network + user,
    (signal) => liveAccount(network, user, signal),
    30000,
  )
  const chart = usePoll(!paper && network + coin + frame, async (signal) => {
    const endTime = Date.now()
    const result = await info(
      network,
      {
        type: 'candleSnapshot',
        req: { coin, interval: frame, startTime: endTime - intervals[frame] * 250000, endTime },
      },
      signal,
    )
    if (!result.length) throw Error('No candles available for this interval.')
    return result.map((b) => ({
      time: b.t / 1000,
      open: +b.o,
      high: +b.h,
      low: +b.l,
      close: +b.c,
      volume: +b.v,
    }))
  })
  const feed = usePoll(
    code,
    async (signal) => {
      const response = await fetch('/api/messages', { headers: { 'X-Desk-Code': code }, signal })
      if (!response.ok) throw Error(await response.text())
      return response.json()
    },
    10000,
  )
  const markets = paper ? sim.markets : market.data || [],
    m = markets.find((item) => item.coin === coin)
  const bars = useMemo(
    () => (paper && m ? candles(m, frame, Date.now()) : chart.data || []),
    [m, frame, paper, chart.data],
  )
  return {
    paper,
    ...sim,
    markets,
    m,
    bars,
    events: code ? feed.data || [] : paper ? sim.book.events : [],
    feedError: feed.error,
    chartError: chart.error,
    account: paper ? sim.account : wallet.data || empty,
    updated: market.at,
    error: paper ? sim.warning : market.error || wallet.error,
  }
}

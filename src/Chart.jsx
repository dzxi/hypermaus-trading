import React, { useEffect, useRef, useState } from 'react'
import {
  createChart,
  createSeriesMarkers,
  CandlestickSeries,
  HistogramSeries,
  AreaSeries,
  LineSeries,
  LineStyle,
  CrosshairMode,
} from 'lightweight-charts'
import {
  CandlestickChart,
  ChartSpline,
  Expand,
  Shrink,
  ChartNoAxesCombined,
  ChevronDown,
  RotateCcw,
  Check,
} from 'lucide-react'
import { intervals, price, pct, compact, digits } from './desk'
import { Coin, IconButton } from './ui'

const up = '#37d9ad',
  down = '#fe627c'
function Canvas({ bars, trades, coin, frame, line, ma, volume, entry, reset }) {
  const element = useRef(null),
    chartRef = useRef(),
    [hover, setHover] = useState()
  useEffect(() => {
    const chart = createChart(element.current, {
      autoSize: true,
      layout: {
        background: { color: 'transparent' },
        textColor: '#989898',
        fontFamily: 'Inter Variable, sans-serif',
        fontSize: 11,
      },
      grid: { vertLines: { color: '#282828' }, horzLines: { color: '#282828' } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: {
        borderVisible: false,
        minimumWidth: 76,
        scaleMargins: { top: 0.09, bottom: volume ? 0.23 : 0.08 },
      },
      timeScale: {
        timeVisible: frame !== '1d',
        secondsVisible: false,
        borderVisible: false,
        rightOffset: 4,
        fixRightEdge: false,
      },
      localization: { locale: 'en-US', priceFormatter: (n) => price(n).replace('$', '') },
    })
    const series = chart.addSeries(line ? AreaSeries : CandlestickSeries, {
      upColor: up,
      downColor: down,
      wickUpColor: up,
      wickDownColor: down,
      borderVisible: false,
      lineColor: up,
      topColor: '#37d9ad48',
      bottomColor: '#37d9ad02',
      lineWidth: 2,
      priceLineStyle: LineStyle.Dashed,
      priceFormat: {
        type: 'price',
        precision: digits(bars.at(-1).close),
        minMove: 10 ** -digits(bars.at(-1).close),
      },
    })
    if (entry)
      series.createPriceLine({
        price: entry,
        color: '#7e95fb',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        title: 'Entry',
        axisLabelVisible: true,
      })
    const vol =
      volume &&
      chart.addSeries(HistogramSeries, {
        priceScaleId: 'volume',
        priceLineVisible: false,
        lastValueVisible: false,
        priceFormat: { type: 'volume' },
      })
    if (vol) vol.priceScale().applyOptions({ scaleMargins: { top: 0.83, bottom: 0 } })
    const avg =
      ma &&
      chart.addSeries(LineSeries, {
        lineWidth: 1,
        color: '#ffc164',
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      })
    chartRef.current = { series, vol, avg, chart, first: true, markers: createSeriesMarkers(series) }
    setHover(null)
    chart.subscribeCrosshairMove((param) => setHover(param.seriesData.get(series)))
    return () => chart.remove()
  }, [coin, frame, line, ma, volume, entry, reset])
  useEffect(() => {
    const { chart, series, vol, avg, first, markers } = chartRef.current
    series.setData(line ? bars.map((b) => ({ time: b.time, value: b.close })) : bars)
    const fills = new Map()
    for (const t of trades.toSorted((a, b) => b.at - a.at)) {
      const step = intervals[frame],
        time = Math.floor(t.at / 1000 / step) * step
      if (t.coin !== coin || time < bars[0].time || time > bars.at(-1).time || fills.has(time)) continue
      const buy = t.buy ?? (t.exit == null ? t.side === 'Long' : t.side === 'Short')
      fills.set(time, {
        time,
        position: buy ? 'belowBar' : 'aboveBar',
        shape: buy ? 'arrowUp' : 'arrowDown',
        color: buy ? up : down,
        size: 1,
      })
      if (fills.size === 4) break
    }
    markers.setMarkers([...fills.values()].sort((a, b) => a.time - b.time))
    if (vol)
      vol.setData(
        bars.map((b) => ({
          time: b.time,
          value: b.volume,
          color: b.close >= b.open ? '#228c78a8' : '#b74760aa',
        })),
      )
    if (avg) {
      let ema = bars[0].close
      avg.setData(bars.map((b) => ({ time: b.time, value: (ema += ((b.close - ema) * 2) / 21) })))
    }
    if (first) {
      const count = Math.min(bars.length, Math.max(38, Math.floor(element.current.clientWidth / 9.4)))
      chart.timeScale().setVisibleLogicalRange({ from: bars.length - count, to: bars.length + 3 })
      chartRef.current.first = false
    }
  }, [bars, trades, coin, frame, line, ma, volume, entry, reset])
  return (
    <div className="canvas">
      <div className="plot" ref={element} />
      {hover && (
        <div className="ohlc">
          {line
            ? price(hover.value)
            : ['open', 'high', 'low', 'close'].map((k) => (
                <span key={k}>
                  {k[0].toUpperCase()} <b>{price(hover[k])}</b>{' '}
                </span>
              ))}
        </div>
      )}
    </div>
  )
}
export function Chart({
  market: m,
  bars,
  trades,
  frame,
  setFrame,
  entry,
  onMarkets,
  full,
  setFull,
  error,
}) {
  const [line, setLine] = useState(false),
    [ma, setMA] = useState(false),
    [volume, setVolume] = useState(true),
    [menu, setMenu] = useState(false),
    [reset, refresh] = useState(0)
  return (
    <section className={'panel chart ' + (full ? 'full' : '')}>
      <div className="market-head">
        <button className="instrument" onClick={onMarkets}>
          <Coin coin={m.coin} />
          {m.coin}-PERP
          <ChevronDown size={17} />
        </button>
        <div className="quote">
          {price(m.mark)}{' '}
          <span className={'tag ' + (m.change >= 0 ? 'green' : 'red')}>{pct(m.change)}</span>
        </div>
        <div className="market-stats">
          <label>
            24h Volume<b>${compact(m.volume)}</b>
          </label>
          <label>
            Funding / 1h<b className={m.funding < 0 ? 'red' : 'green'}>{Number.isFinite(m.funding) ? m.funding.toFixed(4) + '%' : '—'}</b>
          </label>
        </div>
      </div>
      <div className="toolbar">
        {Object.keys(intervals).map((f) => (
          <button key={f} className={frame === f ? 'on' : ''} onClick={() => setFrame(f)}>
            {f === '1d' ? '1D' : f}
          </button>
        ))}
        <i />
        <IconButton
          title="Candlestick chart"
          active={!line}
          onClick={() => setLine(false)}
          icon={CandlestickChart}
        />
        <IconButton title="Line chart" active={line} onClick={() => setLine(true)} icon={ChartSpline} />
        <i />
        <div className="relative">
          <button className={ma ? 'on' : ''} aria-label="Indicators" onClick={() => setMenu(!menu)}>
            <ChartNoAxesCombined size={17} />
            <span className="hide-sm">Indicators</span>
          </button>
          {menu && (
            <>
              <button
                aria-label="Dismiss indicators"
                className="dismiss"
                onClick={() => setMenu(false)}
              />
              <div className="popover">
                <button onClick={() => setMA(!ma)}>EMA 20 {ma && <Check />}</button>
                <button onClick={() => setVolume(!volume)}>Volume {volume && <Check />}</button>
              </div>
            </>
          )}
        </div>
        <div className="spacer" />
        <IconButton title="Reset zoom" icon={RotateCcw} onClick={() => refresh(reset + 1)} />
        <IconButton
          title={full ? 'Exit fullscreen' : 'Fullscreen'}
          icon={full ? Shrink : Expand}
          onClick={() => setFull(!full)}
        />
      </div>
      {bars.length ? (
        <Canvas {...{ bars, trades, coin: m.coin, frame, line, ma, volume, entry, reset }} />
      ) : (
        <div className="empty">{error || 'Loading candles…'}</div>
      )}
    </section>
  )
}

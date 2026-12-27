import React, { useRef, useEffect, useState } from 'react'
import {
  X,
  Wallet,
  ChartNoAxesCombined,
  Layers,
  Target,
  Eye,
  EyeOff,
  Search,
  Expand,
  Radio,
  ChevronRight,
  MessageSquareText,
} from 'lucide-react'
import { price, usd, pct, signed } from './desk'
export const tint = (n) => (n < 0 ? 'red' : 'green')
export function IconButton({ icon: I, title, active, onClick }) {
  return (
    <button
      className={'icon ' + (active ? 'on' : '')}
      aria-label={title}
      title={title}
      onClick={onClick}
    >
      <I size={18} />
    </button>
  )
}
export function Coin({ coin }) {
  const logos = {
    BTC: (
      <svg viewBox="0 0 32 32">
        <circle r="16" cx="16" cy="16" fill="#f99b19" />
        <text
          x="16"
          y="23"
          transform="rotate(14 16 16)"
          fill="white"
          textAnchor="middle"
          fontSize="21"
          fontWeight="800"
        >
          ₿
        </text>
      </svg>
    ),
    ETH: (
      <svg viewBox="0 0 32 32">
        <circle r="16" cx="16" cy="16" fill="#607ef7" />
        <path fill="#fff" d="M16 3 8 16l8 5 8-5zm0 20-8-5 8 11 8-11Z" />
        <path fill="#a5b8ff" d="M16 3v18l8-5zm0 20v6l8-11Z" />
        <path fill="#3858bc" opacity=".48" d="m8 16 8 5 8-5-8-4Z" />
      </svg>
    ),
    SOL: (
      <svg viewBox="0 0 32 32">
        <circle r="16" cx="16" cy="16" fill="#080a10" />
        <path fill="#4cf3c6" d="m9 7-4 5h18l4-5Z" />
        <path fill="#6aa9f9" d="m5 14 4 4h18l-4-4Z" />
        <path fill="#a671ff" d="m9 20-4 5h18l4-5Z" />
      </svg>
    ),
  }
  return <span className="coin">{logos[coin] || coin[0]}</span>
}
const faces = import.meta.glob('./faces/*.webp', { eager: true, import: 'default', query: '?inline' })
export const roleColors = {
  'Desk Lead': 'green',
  'Market Analyst': 'teal',
  'Risk Manager': 'purple',
  'Execution Trader': 'blue',
  Strategist: 'orange',
  'Research Analyst': 'pink',
  'Trade Reviewer': 'cyan',
}
const ink = {
  green: '#6ee7a6', teal: '#60e6bd', purple: '#b595ff', blue: '#6bafff',
  orange: '#ffc06c', pink: '#f899bf', cyan: '#88ddee', red: '#ff8590',
  yellow: '#ffda75', coral: '#ff977e',
}
export function Avatar({ color, size = 42 }) {
  const src = faces[`./faces/${color}.webp`] || faces['./faces/mausbot.webp']
  return <img className="avatar" width={size} height={size} alt="" src={src} />
}
export function Modal({ title, children, close, wide = false }) {
  const ref = useRef()
  useEffect(() => {
    ref.current.showModal()
  }, [])
  return (
    <dialog
      aria-label={title}
      className={wide ? 'wide' : ''}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close?.()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close?.()
      }}
    >
      <div className="dialog-inner">
        <header>
          <h2>{title}</h2>
          {close && <IconButton title="Close dialog" icon={X} onClick={close} />}
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Spark({ points, color, large = false }) {
  const [idx, set] = useState(null)
  const id = React.useId().replaceAll(':', '')
  if (points.length < 2) return null
  const lo = Math.min(...points),
    hi = Math.max(...points),
    h = large ? 86 : 42,
    w = large ? 300 : 112
  const coords = points.map((p, i) => [
    (i * w) / (points.length - 1),
    h - 3 - ((p - lo) / (hi - lo || 1)) * (h - 6),
  ])

  return (
    <div className={'spark ' + (large ? 'big' : '')} style={{ color }}>
      <svg
        viewBox={`0 0 ${w} ${h + 2}`}
        preserveAspectRatio="none"
        onPointerLeave={() => set(null)}
        onPointerMove={(e) => {
          if (large)
            set(
              Math.round(
                Math.max(
                  0,
                  Math.min(
                    1,
                    (e.clientX - e.currentTarget.getBoundingClientRect().left) /
                      e.currentTarget.clientWidth,
                  ),
                ) *
                  (points.length - 1),
              ),
            )
        }}
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".27" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={`0,${h + 2} ${coords.join(' ')} ${w},${h + 2}`} fill={`url(#${id})`} />
        <polyline
          points={coords.join(' ')}
          fill="none"
          stroke="currentColor"
          strokeWidth={large ? 2 : 1.8}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
        {coords[idx] && <circle cx={coords[idx][0]} cy={coords[idx][1]} r="3" fill="currentColor" />}
      </svg>
      {large && <b>{usd(points[idx] ?? points.at(-1))}</b>}
    </div>
  )
}
export function Stats({ account: a, show }) {
  const [hide, set] = useState(false)
  const closed = a.history.filter((h) => h.profit !== 0),
    wins = closed.filter((h) => h.profit > 0).length
  const rate = closed.length ? (wins / closed.length) * 100 : null
  const open = a.positions.reduce((s, p) => s + p.profit, 0)
  const series = [a.balance, a.points, a.openSeries || [], a.rates || []]
  const cards = [
    [
      'Account balance',
      Wallet,
      usd(a.equity),
      a.equity != null && a.day != null && a.equity > a.day ? (
        <>
          <strong className={tint(a.day)}>{pct((100 * a.day) / (a.equity - a.day))}</strong> 24h
        </>
      ) : (
        'Perpetuals'
      ),
      '#42deba',
    ],
    [
      '24h P&L',
      ChartNoAxesCombined,
      signed(a.day),
      a.day != null ? 'Last 24 hours' : 'No history',
      a.day < 0 ? '#ff677f' : '#42deba',
    ],
    [
      'Unrealized P&L',
      Layers,
      a.equity == null ? '—' : signed(open),
      <>
        {a.positions.length} open {a.positions.length === 1 ? 'position' : 'positions'}
      </>,
      open < 0 ? '#ff677f' : '#6da7ff',
    ],
    [
      'Win rate',
      Target,
      rate == null ? '—' : rate.toFixed(1) + '%',
      <>
        <strong className="green">{wins}W</strong>
        <span className="red">{closed.length - wins}L</span>
      </>,
      '#ae8afa',
    ],
  ]
  return (
    <div className="stats">
      {cards.map(([name, I, value, sub, color], i) => (
        <section className="stat panel" key={name}>
          <div className="stat-title">
            <I size={17} />
            {name}
            {i === 0 && (
              <IconButton
                title={hide ? 'Show balances' : 'Hide balances'}
                icon={hide ? EyeOff : Eye}
                onClick={() => set(!hide)}
              />
            )}
          </div>
          <button
            className="stat-body"
            onClick={() =>
              show(
                i === 3
                  ? 'History'
                  : i === 2
                    ? 'Positions'
                    : a.equity == null
                      ? 'Account'
                      : 'Performance',
              )
            }
          >
            <strong
              className={
                'metric ' +
                (i === 1 && a.day != null ? tint(a.day) : i === 2 && a.equity != null ? tint(open) : '')
              }
            >
              {hide && i < 3 ? '••••••' : value}
            </strong>
            <span className="sub">{sub}</span>
            <Spark points={series[i]} color={color} />
          </button>
        </section>
      ))}
    </div>
  )
}
export function Feed({ chat, events, local, connect, expand, expanded = false, onMarket, status }) {
  const [filter, setFilter] = useState('All'),
    [q, search] = useState(''),
    [find, setFind] = useState(expanded),
    [bot, setBot] = useState(''),
    [limit, setLimit] = useState(40)
  const visible = events.filter(
    (e) =>
      (!bot || e.bot === bot) &&
      (!q || (e.bot + ' ' + e.text).toLowerCase().includes(q.toLowerCase())) &&
      (filter === 'All' ||
        (filter === 'Trades' && /Execution|Reviewer/.test(e.bot)) ||
        (filter === 'Signals' && /Analyst|Strategist/.test(e.bot)) ||
        (filter === 'Risk' && /Risk/.test(e.bot))),
  )
  return (
    <section className={'panel feed ' + (expanded ? 'expanded' : '')}>
      {!expanded && (
        <header>
          <MessageSquareText size={20} />
          <h2>Bot feed</h2>
          <span className="spacer" />
          <IconButton
            title="Search messages"
            icon={Search}
            active={find}
            onClick={() => {
              if (find) search('')
              setFind(!find)
            }}
          />
          <IconButton title="Expand feed" icon={Expand} onClick={expand} />
        </header>
      )}
      <div className="feed-filters">
        {local ? (
          <select aria-label="Filter bots" value={bot} onChange={(e) => setBot(e.target.value)}>
            <option value="">All bots</option>
            {[...new Set(events.map((e) => e.bot))].map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        ) : (
          ['All', 'Trades', 'Signals', 'Risk'].map((f) => (
            <button className={filter === f ? 'on' : ''} onClick={() => setFilter(f)} key={f}>
              {f}
            </button>
          ))
        )}
        <span className="spacer" />
        {events.length > 0 && !status && (
          <span className="stream">
            <i className="dot" /> {local ? 'Local' : 'Paper'}
          </span>
        )}
      </div>
      {(find || q) && (
        <input
          className="search"
          autoFocus
          type="search"
          value={q}
          onChange={(e) => search(e.target.value)}
          placeholder="Search messages…"
          aria-label="Search messages"
        />
      )}
      <div className="messages">
        {status && <div className="notice">{status}</div>}
        {visible.slice(0, limit).map(({ bot, color = roleColors[bot], at, text, trade: t, coin, id }, i) => (
          <article key={id || at + '-' + bot + '-' + i}>
            <Avatar color={color} />
            <div>
              <div className="author">
                <b style={{ color: ink[color] }}>{bot}</b>
                <time title={new Date(at).toLocaleString()}>
                  {new Date(at).toLocaleTimeString('en-GB', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </time>
              </div>
              <p>
                {local
                  ? text
                  : text
                      .split(/(BTC|ETH|SOL|\$[\d,.]*\d)/g)
                      .map((s, j) => (j % 2 ? <b key={j}>{s}</b> : s))}
              </p>
              {t && (
                <button className="fill" onClick={() => onMarket(coin)}>
                  <Coin coin={coin} />
                  <b>{coin}-PERP</b>
                  <span className={'tag ' + (t.side === 'Long' ? 'green' : 'red')}>{t.side}</span>
                  <span className="spacer" />
                  <b className={t.profit == null ? '' : tint(t.profit)}>
                    {t.profit == null ? price(t.entry) : signed(t.profit)}
                  </b>
                  <ChevronRight size={14} />
                </button>
              )}
            </div>
          </article>
        ))}
        {!visible.length && (
          <div className="empty">
            {!events.length && !local
              ? 'Connect OpenMausBot to see local replies.'
              : 'No matching messages'}
          </div>
        )}
        {visible.length > limit && (
          <button className="more" onClick={() => setLimit(limit + 40)}>
            Load more
          </button>
        )}
      </div>
      <div className="chat-action"><button className="primary" onClick={chat}>
        <MessageSquareText size={16}/>Message a bot
      </button></div>
      <button className="source" onClick={connect}>
        <Radio size={16} />
        {local ? 'Manage OpenMausBot' : 'Connect OpenMausBot'}
        <ChevronRight size={15} />
      </button>
    </section>
  )
}

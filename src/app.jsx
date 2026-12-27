import React, { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  ChartCandlestick,
  History,
  Settings,
  ChevronDown,
  Plus,
  ArrowRight,
  Radio,
  ShieldCheck,
} from 'lucide-react'
import '@fontsource-variable/inter'
import './style.css'
import { useDesk } from './data'
import { openTrade, settle, price, usd, signed, pct } from './desk'
import { Stats, Feed, Modal, Coin, tint, IconButton, Spark, Avatar } from './ui'
import { Chart } from './Chart'

const tabs = ['Positions', 'Open orders', 'Trade history']
function Ledger({ account: a, tab, setTab, onMarket, onClose, paper, standalone = false }) {
  const rows = [a.positions, a.orders, a.history][tab],
    pos = tab === 0,
    order = tab === 1
  return (
    <section className={'panel ledger ' + (standalone ? 'standalone' : '')}>
      {!standalone && (
        <header>
          {tabs.map((label, i) => (
            <button className={tab === i ? 'selected' : ''} onClick={() => setTab(i)} key={label}>
              {label}
              {i < 2 && <span>{i ? a.orders.length : a.positions.length}</span>}
            </button>
          ))}
        </header>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                'Market',
                'Side',
                'Size',
                ...(pos
                  ? ['Entry price', 'Mark price', 'Unrealized P&L']
                  : order
                    ? ['Price', 'Placed']
                    : ['Fill price', 'Realized P&L', 'Time']),
                ...(pos && paper ? ['Action'] : []),
              ].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p, i) => (
              <tr key={p.coin + i}>
                <td>
                  <button className="market-link" onClick={() => onMarket(p.coin)}>
                    <Coin coin={p.coin} />
                    {p.coin}-PERP
                  </button>
                </td>
                <td>
                  <span className={'tag ' + (/Short|Sell/.test(p.side) ? 'red' : 'green')}>
                    {p.side}
                  </span>
                </td>
                <td>{p.size}</td>
                {pos ? (
                  <>
                    <td>{price(p.entry)}</td>
                    <td>{price(p.mark)}</td>
                    <td className={tint(p.profit)}>
                      <b>{signed(p.profit)}</b>
                    </td>
                    {paper && (
                      <td>
                        <button
                          className="close"
                          aria-label={'Close ' + p.coin}
                          onClick={() => onClose(p)}
                        >
                          Close
                        </button>
                      </td>
                    )}
                  </>
                ) : (
                  <>
                    <td>{price(order ? p.limit : p.exit)}</td>
                    {!order && <td className={tint(p.profit)}>{signed(p.profit)}</td>}
                    <td>
                      {new Date(p.at).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <div className="empty">
          {!paper && a.equity == null
            ? 'Enter a public account address to load trading activity.'
            : 'No ' + tabs[tab].toLowerCase()}
        </div>
      )}
    </section>
  )
}
function MarketPicker({ markets, choose }) {
  const [q, set] = useState('')
  const matches = markets.filter((m) =>
    (m.coin + ' ' + (m.name || '')).toLowerCase().includes(q.trim().toLowerCase()),
  )
  return (
    <>
      <input
        autoFocus
        type="search"
        placeholder="Search markets"
        aria-label="Search markets"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <div className="choices">
        {matches.map((m) => (
          <button key={m.coin} onClick={() => choose(m.coin)}>
            <Coin coin={m.coin} />
            <b>{m.coin}-PERP</b>
            <span className="spacer" />
            {price(m.mark)}
            <span className={tint(m.change)}>{pct(m.change)}</span>
          </button>
        ))}
        {!matches.length && <div className="empty">No matching markets</div>}
      </div>
    </>
  )
}
function Ticket({ d, coin, close, finish }) {
  const free = d.markets.find((m) => !d.book.positions.some((p) => p.coin === m.coin))
  const [symbol, select] = useState(
      d.book.positions.some((p) => p.coin === coin) && free ? free.coin : coin,
    ),
    [side, change] = useState('Long'),
    [size, qty] = useState(''),
    [stop, protect] = useState(''),
    [review, setReview] = useState(null),
    [error, warn] = useState('')
  if (!free) return <p>All paper markets have an open position. Close one before opening a new trade.</p>
  const current = d.markets.find((m) => m.coin === symbol).mark,
    mark = review?.entry ?? current
  function submit(e) {
    e.preventDefault()
    try {
      if (review) {
        if (review.book !== d.book) throw Error('The book changed. Review a new ticket.')
        const quotes = d.markets.map((m) => (m.coin === symbol ? { ...m, mark } : m))
        d.update(openTrade(d.book, quotes, review, Date.now()))
        finish()
      } else {
        const ticket = { coin: symbol, side, size: +size, stop: +stop }
        openTrade(d.book, d.markets, ticket, Date.now())
        setReview({ ...ticket, entry: mark, book: d.book })
      }
      warn('')
    } catch (err) {
      warn(err.message)
      setReview(null)
    }
  }
  return (
    <form onSubmit={submit}>
      <p>Paper market order · 1× · Simulated fills only</p>
      <fieldset disabled={!!review}>
        <label>
          Market
          <select
            value={symbol}
            onChange={(e) => {
              select(e.target.value)
              protect('')
            }}
          >
            {d.markets.map((m) => (
              <option
                key={m.coin}
                value={m.coin}
                disabled={d.book.positions.some((p) => p.coin === m.coin)}
              >
                {m.coin}-PERP{d.book.positions.some((p) => p.coin === m.coin) ? ' (already open)' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="segments">
          {['Long', 'Short'].map((s) => (
            <button
              key={s}
              type="button"
              className={side === s ? 'on ' + (s === 'Long' ? 'green' : 'red') : ''}
              onClick={() => change(s)}
            >
              {s}
            </button>
          ))}
        </div>
        <label>
          Size ({symbol})
          <input
            type="number"
            step="any"
            required
            min="0"
            placeholder="0.00"
            value={size}
            onChange={(e) => qty(e.target.value)}
          />
        </label>
        <label>
          Stop price (USD)
          <input
            type="number"
            step="any"
            min="0"
            required
            placeholder={side === 'Long' ? 'Below entry' : 'Above entry'}
            value={stop}
            onChange={(e) => protect(e.target.value)}
          />
        </label>
      </fieldset>
      <div className="details">
        <p>
          Entry <b>{price(mark)}</b>
        </p>
        <p>
          Order value <b>{usd(size * mark)}</b>
        </p>
        <p>
          Loss at stop <b className="red">{stop ? usd(Math.abs(stop - mark) * size) : '—'}</b>
        </p>
      </div>
      <p>Stops are checked while paper mode is open. Fees and slippage are excluded.</p>
      {error && (
        <p className="red" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="button" onClick={() => (review ? setReview(null) : close())}>
          {review ? 'Edit' : 'Cancel'}
        </button>
        <button className="primary">{review ? 'Confirm paper trade' : 'Review trade'}</button>
      </div>
    </form>
  )
}
function Account({ network, user, apply }) {
  const [choice, set] = useState(network),
    [address, edit] = useState(user)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        apply(choice, choice === 'Paper' ? '' : address.trim())
      }}
    >
      <div className="segments">
        {['Paper', 'Mainnet', 'Testnet'].map((n) => (
          <button key={n} type="button" className={choice === n ? 'on' : ''} onClick={() => set(n)}>
            {n}
          </button>
        ))}
      </div>
      {choice === 'Paper' ? (
        <p>
          Practice with simulated quotes, desk messages and positions. Paper trades are stored in this
          browser.
        </p>
      ) : (
        <>
          <p>
            View Hyperliquid markets and optionally track a public account. Only the standard perpetuals
            account is shown. Orders are disabled.
          </p>
          <label>
            Public account address (optional)
            <input
              placeholder="0x…"
              maxLength={42}
              pattern="0x[a-fA-F0-9]{40}"
              title="Enter a 42-character public address"
              value={address}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <p>
            Use the main or sub-account address. Never enter a private key. The public address is sent
            directly to Hyperliquid and held in this tab.
          </p>
        </>
      )}
      <button className="primary">{choice === 'Paper' ? 'Use paper account' : 'View ' + choice}</button>
    </form>
  )
}
function Connect({ code, save }) {
  const [pin, set] = useState(''),
    [error, warn] = useState('')
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        try {
          const r = await fetch('/api/messages', { headers: { 'X-Desk-Code': pin.trim() } })
          if (!r.ok) throw Error(await r.text())
          save(pin.trim())
        } catch (err) {
          warn(err.message)
        }
      }}
    >
      <p>
        Display bot replies across local OpenMausBot conversations, including non-trading threads. The
        feed refreshes every 10 seconds. Messages stay on this computer.
      </p>
      {code ? (
        <button type="button" className="primary" onClick={() => save('')}>
          Disconnect local feed
        </button>
      ) : (
        <>
          <label>
            Local feed code
            <input
              type="password"
              autoComplete="off"
              required
              placeholder="Code from the server window"
              value={pin}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <p>
            Open Start HyperMaus.cmd and use the code in its window with the dashboard it opens. This
            read-only connection ends when you refresh the page.
          </p>
          {error && (
            <p className="red" role="alert">
              {error}
            </p>
          )}
          <button className="primary">Show local messages</button>
        </>
      )}
    </form>
  )
}
function App() {
  const [dialog, show] = useState(''),
    [network, setNetwork] = useState('Paper'),
    [user, watch] = useState(''),
    [coin, select] = useState('BTC'),
    [frame, setFrame] = useState('1h'),
    [tab, setTab] = useState(0),
    [full, setFull] = useState(false),
    [closing, setClosing] = useState(),
    [code, connect] = useState(''),
    [toast, notify] = useState('')
  const d = useDesk(network, user, coin, frame, code)
  useEffect(() => {
    function escape(e) {
      if (e.key === 'Escape' && !dialog) setFull(false)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [dialog])
  useEffect(() => {
    const id = setTimeout(() => notify(''), 3200)
    return () => clearTimeout(id)
  }, [toast])
  const close = () => show('')
  function choose(c) {
    if (!d.markets.some((m) => m.coin === c)) {
      notify('Market unavailable on this network.')
      return
    }
    select(c)
    close()
  }
  const plate = {
    account: d.account,
    paper: d.paper,
    onMarket: choose,
    onClose: (p) => {
      setClosing(p)
      show('Close position')
    },
  }
  const feed = {
    events: d.events,
    local: !!code,
    connect: () => show('OpenMausBot'),
    expand: () => show('Bot feed'),
    onMarket: choose,
    status: d.feedError,
  }
  const finish = (message) => {
    close()
    setTab(0)
    notify(message)
  }
  const active = d.account.positions.find((p) => p.coin === closing?.coin && p.at === closing?.at)
  return (
    <>
      <div className="top">
        <div className="top-inner">
          <div className="brand">
            <img src="/mouse.svg" alt="" />
            HyperMaus<span>Trading</span>
          </div>
          <nav>
            {[
              [LayoutDashboard, 'Dashboard'],
              [ChartCandlestick, 'Markets'],
              [Avatar, 'Bots'],
              [History, 'History'],
            ].map(([I, n]) => (
              <button
                key={n}
                className={(dialog === 'Bot feed' ? 'Bots' : dialog || 'Dashboard') === n ? 'selected' : ''}
                onClick={() => {
                  if (n === 'Dashboard') {
                    setTab(0)
                    window.scrollTo({ top: 0 })
                  } else show(n === 'Bots' ? 'Bot feed' : n)
                }}
              >
                <I size={n === 'Bots' ? 21 : 17} />
                {n}
              </button>
            ))}
          </nav>
          <div className="controls">
            <button className="mode" onClick={() => show('Account')}>
              <i className={'dot ' + (d.paper ? 'amber' : '')} />
              {network}
              <span className="hide-sm">{d.paper ? ' trading' : ' · Read only'}</span>
              <ChevronDown size={15} />
            </button>
            <IconButton title="Settings" icon={Settings} onClick={() => show('Settings')} />
            <button className="primary" onClick={() => show(d.paper ? 'New trade' : 'Account')}>
              <Plus size={17} />
              {d.paper ? 'New trade' : 'Account'}
            </button>
          </div>
        </div>
      </div>
      <main>
        {d.error && (
          <p className="notice" role="alert">
            {d.error} {d.paper ? '' : 'Retrying automatically.'}
          </p>
        )}
        <Stats account={d.account} show={show} />
        <div className="desk">
          <div className="left">
            {d.m ? (
              <Chart
                market={d.m}
                bars={d.bars}
                trades={d.paper ? [...d.account.positions, ...d.account.history] : d.account.history}
                error={d.chartError}
                {...{ frame, setFrame, full, setFull }}
                entry={d.account.positions.find((p) => p.coin === coin)?.entry}
                onMarkets={() => show('Markets')}
              />
            ) : (
              <div className="panel chart empty">{d.error || 'Loading Hyperliquid markets…'}</div>
            )}
            <Ledger {...plate} tab={tab} setTab={setTab} />
          </div>
          <Feed {...feed} key={code + network} />
        </div>
        <footer>
          <span>
            <i className="dot" />
            {d.paper
              ? 'Simulated market · Paper account'
              : network +
                ' · Read only ' +
                (d.updated ? ' · ' + new Date(d.updated).toLocaleTimeString() : '')}
          </span>
          <a href="https://www.tradingview.com/" rel="noreferrer" target="_blank">
            Lightweight Charts™ by TradingView
          </a>
        </footer>
      </main>
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
      {dialog && (
        <Modal
          title={dialog}
          close={close}
          wide={['History', 'Positions', 'Performance'].includes(dialog)}
        >
          {dialog === 'Markets' && <MarketPicker markets={d.markets} choose={choose} />}
          {dialog === 'Bot feed' && <Feed {...feed} expanded />}
          {dialog === 'OpenMausBot' && (
            <Connect
              code={code}
              save={(pin) => {
                connect(pin)
                close()
              }}
            />
          )}
          {dialog === 'Account' && (
            <Account
              network={network}
              user={user}
              apply={(n, u) => {
                setNetwork(n)
                watch(u)
                select('BTC')
                setTab(0)
                close()
              }}
            />
          )}
          {dialog === 'Settings' && (
            <div className="choices">
              <button onClick={() => show('Account')}>
                <ShieldCheck />
                Account
                <span className="spacer" />
                {network}
                <ArrowRight />
              </button>
              <button onClick={() => show('OpenMausBot')}>
                <Radio />
                OpenMausBot
                <span className="spacer" />
                {code ? 'Local' : 'Disconnected'}
                <ArrowRight />
              </button>
              <p>
                Chart arrows mark the four most recent buy or sell candles in this market. Green means
                buy and red means sell. Times on the chart are UTC.
              </p>
              <p>
                HyperMaus Trading uses the{' '}
                <a
                  href="https://github.com/galleonlabs/hypergrok-trading-desk"
                  target="_blank"
                  rel="noreferrer"
                >
                  HyperGrok desk
                </a>{' '}
                by Andrew Wilkinson and Galleon Labs. Run <code>npm run team</code> to prepare the seven
                OpenMausBot roles.
              </p>
            </div>
          )}
          {dialog === 'New trade' && (
            <Ticket d={d} coin={coin} close={close} finish={() => finish('Paper trade opened')} />
          )}
          {dialog === 'Close position' &&
            (active ? (
              <>
                <p>
                  Close {active.size} {active.coin} at the current simulated mark of {price(active.mark)}
                  ? This also removes its stop.
                </p>
                <div className="details">
                  <p>
                    Estimated P&L <b className={tint(active.profit)}>{signed(active.profit)}</b>
                  </p>
                </div>
                <div className="actions">
                  <button onClick={close}>Cancel</button>
                  <button
                    className="primary"
                    onClick={() => {
                      d.update(
                        settle(
                          d.book,
                          d.book.positions.find((p) => p.coin === active.coin),
                          active.mark,
                          Date.now(),
                        ),
                      )
                      finish('Paper position closed')
                    }}
                  >
                    Confirm close
                  </button>
                </div>
              </>
            ) : (
              <p>Position no longer open.</p>
            ))}
          {['History', 'Positions'].includes(dialog) && (
            <>
              <p>
                {d.paper ? 'Paper account' : 'Hyperliquid · ' + network + ' · Recent fills before fees'}
              </p>
              <Ledger {...plate} standalone tab={dialog === 'History' ? 2 : 0} />
            </>
          )}
          {dialog === 'Performance' && (
            <>
              <p>
                {d.paper
                  ? 'Illustrative paper equity · 24 hours'
                  : 'Perpetuals account value · 24 hours'}
              </p>
              {d.account.balance.length > 1 ? (
                <Spark large color="#45e4b6" points={d.account.balance} />
              ) : (
                <p>No portfolio history available.</p>
              )}
              <div className="details">
                <p>
                  Account balance <b>{usd(d.account.equity)}</b>
                </p>
                <p>
                  24h P&L <b>{signed(d.account.day)}</b>
                </p>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)

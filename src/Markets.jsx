import React, { useState } from 'react'
import { ArrowDown, ArrowUp, Layers, MessageSquareText } from 'lucide-react'
import { price, pct, compact, usd } from './desk'
import { Coin, tint } from './ui'
import { rank, ladder } from './planner'

const columns = { mark: 'Mark', change: '24h', volume: 'Volume', funding: 'Funding', oi: 'OI' }
const dollars = (n) => (Number.isFinite(n) ? '$' + compact(n) : '—')
export function Markets({ markets, choose, network, chat }) {
  const [q, set] = useState('')
  const [sort, order] = useState('volume')
  const [desc, flip] = useState(true)
  const [plan, open] = useState()
  if (plan) return <Planner market={plan} network={network} back={() => open()} chat={chat} />
  const matches = rank(
    markets.filter((m) =>
      (m.coin + ' ' + (m.name || '')).toLowerCase().includes(q.trim().toLowerCase()),
    ),
    sort,
    desc,
  )
  const Arrow = desc ? ArrowDown : ArrowUp
  return (
    <>
      <input
        autoFocus
        type="search"
        placeholder="Search perpetuals"
        aria-label="Search markets"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <p>
        {network} · {matches.length} markets · 24h volume and open interest in USD · Hourly funding
      </p>
      <div className="scanner">
        <div className="scan-row labels">
          Market
          {Object.entries(columns).map(([key, label]) => (
            <button
              key={key}
              className={sort === key ? 'active' : ''}
              onClick={() => {
                order(key)
                flip(key === sort ? !desc : true)
              }}
            >
              {label}
              {sort === key && <Arrow size={13} />}
            </button>
          ))}
        </div>
        {matches.map((m) => (
          <div className="scan-line" key={m.coin}>
            <button className="scan-row" onClick={() => choose(m.coin)}>
              <b>
                <Coin coin={m.coin} />
                {m.coin}
              </b>
              <span>{price(m.mark)}</span>
              <span className={tint(m.change)}>{pct(m.change)}</span>
              <span>{dollars(m.volume)}</span>
              <span className={tint(m.funding)}>
                {Number.isFinite(m.funding) ? m.funding.toFixed(4) + '%' : '—'}
              </span>
              <span>{dollars(m.oi)}</span>
            </button>
            <button className="plan-btn" aria-label={'Plan ' + m.coin} onClick={() => open(m)}>
              <Layers size={14} />
              Plan
            </button>
          </div>
        ))}
        {!matches.length && <div className="empty">No matching markets</div>}
      </div>
    </>
  )
}

function Planner({ market, network, back, chat }) {
  const { coin, mark } = market
  const [side, change] = useState('Long')
  const defaults = (sign) => ({
    start: mark,
    end: +(mark * (1 - sign * 0.01)).toPrecision(7),
    stop: +(mark * (1 - sign * 0.02)).toPrecision(7),
    count: 3,
    budget: 50,
    cost: 12,
  })
  const [fields, update] = useState(() => defaults(1))
  const values = Object.fromEntries(
    Object.entries(fields).map(([k, v]) => [k, v === '' ? NaN : Number(v)]),
  )
  const plan = ladder({ ...values, side })
  const quantity = (n) => +n.toPrecision(7)
  const labels = {
    start: 'First entry ($)',
    end: 'Last entry ($)',
    stop: 'Stop ($)',
    count: 'Levels (2–10)',
    budget: 'Risk budget ($)',
    cost: 'Round-trip costs (bps)',
  }
  function review() {
    chat({
      name: 'Risk Manager',
      text: [
        `Review this hypothetical ${network} ${coin}-PERP ${side} ladder. No execution.`,
        `Entries: ${plan.levels.map(quantity).join(', ')} USD, ${quantity(plan.size / values.count)} ${coin} each.`,
        `Average ${price(plan.average)}, notional ${usd(plan.notional)}, stop ${price(values.stop)}.`,
        `Risk budget ${usd(values.budget)} including ${values.cost} bps costs. Check partial fills, gap risk and missing limits.`,
      ].join('\n'),
    })
  }
  return (
    <>
      <div className="plan-head">
        <button onClick={back}>← Scanner</button>
        <b>
          {coin}-PERP · {network}
        </b>
        <select
          aria-label="Side"
          value={side}
          onChange={(e) => {
            change(e.target.value)
            const { end, stop } = defaults(e.target.value === 'Long' ? 1 : -1)
            update({ ...fields, end, stop })
          }}
        >
          <option>Long</option>
          <option>Short</option>
        </select>
      </div>
      <form className="plan-fields" onSubmit={(e) => e.preventDefault()}>
        {Object.entries(labels).map(([k, label]) => (
          <label key={k}>
            {label}
            <input
              type="number"
              step={k === 'count' ? 1 : 'any'}
              value={fields[k]}
              onChange={(e) => update({ ...fields, [k]: e.target.value })}
            />
          </label>
        ))}
      </form>
      {plan ? (
        <>
          <div className="ladder">
            {plan.levels.map((n, i) => (
              <span key={i}>
                L{i + 1} <b>{price(n)}</b>
              </span>
            ))}
          </div>
          <div className="details">
            <p>
              Per level
              <b>
                {quantity(plan.size / values.count)} {coin}
              </b>
            </p>
            <p>
              Average entry<b>{price(plan.average)}</b>
            </p>
            <p>
              Total notional<b>{usd(plan.notional)}</b>
            </p>
            <p>
              Loss at stop incl. {usd(plan.friction)} costs<b className="red">{usd(values.budget)}</b>
            </p>
          </div>
          <p>
            Assumes equal quantities, all levels filled and exit at the stop. Gaps, funding and exchange
            rounding can change losses. Planning only.
          </p>
          <button className="primary" onClick={review}>
            <MessageSquareText size={16} />
            Draft risk review
          </button>
        </>
      ) : (
        <div className="notice">
          Use positive prices and budget, 2–10 whole levels and 0–9999 bps.{' '}
          {side === 'Long' ? 'First entry > last entry > stop.' : 'First entry < last entry < stop.'}
        </div>
      )}
    </>
  )
}

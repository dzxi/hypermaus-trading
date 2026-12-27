import React, { useState, useRef, useEffect } from 'react'
import { Send, ChartNoAxesCombined, ShieldCheck } from 'lucide-react'
import { Avatar, roleColors } from './ui'
import { Connect } from './Setup'
import { price, pct } from './desk'

async function request(code, path, options) {
  const response = await fetch('/api/chat' + path, {
    ...options,
    headers: { 'X-Desk-Code': code, 'Content-Type': 'application/json' },
  })
  if (!response.ok) throw Error((await response.text()) || 'Check the local desk connection.')
  return response.json()
}

export function Chat({ code, connect, draft, market, network, updated }) {
  const [targets, list] = useState()
  const [thread, select] = useState('')
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const [drafts, save] = useState({})
  const target = targets?.find((t) => t.thread === thread)
  useEffect(() => {
    if (!code) return
    const controller = new AbortController()
    request(code, '', { signal: controller.signal })
      .then((items) => {
        list(items)
        const matches = items.filter((t) => t.name === draft?.name)
        const first = !draft
          ? items[0]
          : new Set(matches.map((t) => t.id)).size === 1
            ? matches[0]
            : null
        if (first) {
          select(first.thread)
          if (draft) save({ [first.thread]: draft.text })
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) warn(e.message)
      })
    return () => controller.abort()
  }, [code])
  if (!code) return <Connect code={code} save={connect} />
  if (error) return <div className="notice">{error}</div>
  if (!targets?.length)
    return <p>{targets ? 'Create a bot in OpenMausBot, then reopen chat.' : 'Loading bots…'}</p>
  const label = (t) => {
    const duplicate = targets.some(
      (other) => other.name === t.name && other.title === t.title && other.thread !== t.thread,
    )
    return t.name + ' · ' + t.title + (duplicate ? ' · ' + t.thread.slice(-8) : '')
  }
  if (!target)
    return (
      <>
        <p>Could not identify a unique {draft.name}. Choose a conversation for your draft.</p>
        <select
          aria-label="Draft recipient"
          value=""
          onChange={(e) => {
            select(e.target.value)
            save({ [e.target.value]: draft.text })
          }}
        >
          <option value="" disabled>
            Select a bot…
          </option>
          {targets.map((t) => (
            <option key={t.thread} value={t.thread}>
              {label(t)}
            </option>
          ))}
        </select>
      </>
    )
  return (
    <div className="chat-layout">
      <aside>
        <small>CONVERSATIONS</small>
        {targets.map((t) => (
          <button
            key={t.thread}
            className={thread === t.thread ? 'current' : ''}
            disabled={busy}
            onClick={() => select(t.thread)}
          >
            <Avatar size={32} color={t.color || roleColors[t.name]} />
            <span>
              {t.name}
              <small>{t.title}</small>
            </span>
          </button>
        ))}
      </aside>
      <div className="conversation">
        <select
          aria-label="Conversation"
          disabled={busy}
          value={thread}
          onChange={(e) => select(e.target.value)}
        >
          {targets.map((t) => (
            <option value={t.thread} key={t.thread}>
              {label(t)}
            </option>
          ))}
        </select>
        <Thread
          key={thread}
          {...{ code, target, busy, wait, network, market, updated }}
          text={drafts[thread] || ''}
          edit={(value) => save((old) => ({ ...old, [thread]: value }))}
        />
      </div>
    </div>
  )
}

function Thread({ code, target, text, edit, busy, wait, market, network, updated }) {
  const [rows, set] = useState([])
  const [status, report] = useState('')
  const [error, warn] = useState('')
  const [revision, refresh] = useState(0)
  const log = useRef()
  const follow = useRef(true)
  const retry = useRef()
  const { id, thread, name } = target
  useEffect(() => {
    const controller = new AbortController()
    let timer
    async function poll() {
      try {
        set(await request(code, '?thread=' + encodeURIComponent(thread), { signal: controller.signal }))
        warn('')
      } catch (e) {
        if (!controller.signal.aborted) warn(e.message)
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, 3000)
    }
    poll()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [revision, code, thread])
  useEffect(() => {
    if (follow.current) log.current.scrollTop = log.current.scrollHeight
  }, [rows])
  async function send(e) {
    e.preventDefault()
    if (!text.trim() || busy) return
    wait(true)
    report('Sending…')
    if (retry.current?.text !== text) retry.current = { id, thread, text, sendId: crypto.randomUUID() }
    try {
      await request(code, '', { method: 'POST', body: JSON.stringify(retry.current) })
      retry.current = null
      edit('')
      report('Sent to ' + name)
      follow.current = true
      refresh((r) => r + 1)
    } catch (e) {
      report(e.message)
    } finally {
      wait(false)
    }
  }
  function brief(prompt) {
    const stamp = new Date(updated || Date.now()).toISOString()
    edit(
      `${network} · ${market.coin}-PERP · ${stamp}\nMark ${price(market.mark)}, 24h ${pct(market.change)}, funding ${market.funding?.toFixed(4) ?? 'unknown'}%.\n${prompt} Analysis only. Do not place orders.`,
    )
  }
  return (
    <>
      <div
        className="thread"
        ref={log}
        role="log"
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 60
        }}
      >
        {!rows.length && !error && (
          <div className="welcome">
            <Avatar size={62} color={target.color || roleColors[name]} />
            <b>{name}</b>
            <p>Ask a question or start with a market brief.</p>
          </div>
        )}
        {rows.map((row) => (
          <div className={'bubble ' + row.role} key={row.id}>
            <small>
              {row.role === 'user' ? 'You' : name} · {new Date(row.at).toLocaleString()}
            </small>
            {row.text}
          </div>
        ))}
      </div>
      {error && (
        <div role="alert" className="notice">
          {error}
        </div>
      )}
      <form className="composer" onSubmit={send}>
        {market && !text && (
          <div className="starters">
            <button
              type="button"
              onClick={() => brief('Check liquidity, trend and catalysts. Cite dated sources.')}
            >
              <ChartNoAxesCombined size={14} />
              {market.coin} brief
            </button>
            <button
              type="button"
              onClick={() => brief('Stress-test both sides. What would invalidate each thesis?')}
            >
              <ShieldCheck size={14} />
              Risk check
            </button>
          </div>
        )}
        <textarea
          aria-label="Message"
          placeholder={'Message ' + name + '…'}
          maxLength={3000}
          disabled={busy}
          value={text}
          onChange={(e) => {
            edit(e.target.value)
            report('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              e.currentTarget.form.requestSubmit()
            }
          }}
        />
        <div className="send-row">
          <small role="status">{status || 'Sends to a real bot. Keep secrets out.'}</small>
          <button className="primary" disabled={busy || !text.trim()}>
            <Send size={15} />
            Send
          </button>
        </div>
      </form>
    </>
  )
}

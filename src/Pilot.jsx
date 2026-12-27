import React, { useEffect, useState } from 'react'
import { Activity, Play, Pause, Square } from 'lucide-react'
import { demoStep, newPaper, validateLimits } from './pilot'
import { Avatar, Spark, tint } from './ui'
import { price, signed } from './desk'
import { Connect } from './Setup'

const defaults = { cap: 500, loss: 25, stop: 1, slippage: 5 }
const labels = {
  cap: 'Max position ($)',
  loss: 'Loss limit ($)',
  stop: 'Stop (%)',
  slippage: 'Slippage (bps)',
}
export const preview = location.hash === '#autopilot'
function start(limits) {
  return demoStep({ limits, book: newPaper(), tick: 0, prices: [98150, 98300], events: [] })
}
export function usePilot(code) {
  const [demo, setDemo] = useState(() => (preview ? start(defaults) : null))
  const [remote, setRemote] = useState({})
  const [fault, setFault] = useState('')
  const [pending, setPending] = useState(false)
  useEffect(() => {
    if (!demo?.running) return
    const timer = setInterval(() => setDemo((s) => (s.running ? demoStep(s) : s)), 5000)
    return () => clearInterval(timer)
  }, [demo?.running])
  useEffect(() => {
    if (!code) {
      setRemote({})
      return
    }
    if (pending) return
    let timer,
      active = true
    async function poll() {
      try {
        const response = await fetch('/api/pilot', { headers: { 'X-Desk-Code': code } })
        if (!response.ok) throw Error()
        const result = await response.json()
        if (active) {
          setRemote(result)
          setFault('')
        }
      } catch {
        if (active) setFault('Status unknown. Check the local service and exchange.')
      }
      if (active) timer = setTimeout(poll, 2500)
    }
    poll()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [code, pending])
  async function command(action, mode, limits, confirm) {
    if (action === 'arm') validateLimits(limits)
    if (action === 'arm' && mode !== 'Demo') setDemo(null)
    if (mode === 'Demo') {
      if (action === 'arm') setDemo(start(limits))
      else
        setDemo((s) =>
          action === 'flatten' ? demoStep(s, true) : { ...s, paused: true, running: !!s.position },
        )
      return
    }
    setPending(true)
    try {
      const result = await fetch('/api/pilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Desk-Code': code },
        body: JSON.stringify({ action, mode, limits, confirm }),
      })
      if (!result.ok) throw Error(await result.text())
      setRemote(await result.json())
    } finally {
      setPending(false)
    }
  }
  return { demo, remote, fault, pending, command }
}

export function Pilot({ pilot, code, connect }) {
  const { demo, remote, command, pending, fault } = pilot
  const [selected, select] = useState(
    remote.running ? remote.mode : demo ? 'Demo' : code ? 'Paper' : 'Demo',
  )
  const mode = remote.running ? remote.mode : selected
  const local = mode === 'Demo'
  const s = (local ? demo : remote.mode === mode ? remote : null) || {}
  const [limits, edit] = useState(s.limits || defaults)
  const [confirm, type] = useState('')
  const [error, warn] = useState('')
  const live = !local && mode !== 'Paper'
  const active = s.running
  const position = s.position
  const fields = active ? s.limits : limits
  async function act(action) {
    warn('')
    try {
      await command(action, mode, limits, confirm)
      type('')
    } catch (e) {
      warn(e.message)
    }
  }
  return (
    <div className="pilot">
      <div className="pilot-head">
        <div className="segments">
          {['Demo', 'Paper', remote.available].filter(Boolean).map((m) => (
            <button
              key={m}
              disabled={(!local && active) || pending}
              className={mode === m ? 'selected' : ''}
              onClick={() => {
                select(m)
                warn('')
                type('')
              }}
            >
              {m}
            </button>
          ))}
        </div>
        <span className={active && !s.paused ? 'green' : ''}>
          <Activity size={15} />
          {s.flatten ? 'Flattening' : s.paused ? 'Entries paused' : active ? 'Running' : 'Disarmed'}
        </span>
      </div>
      {!local && !code ? (
        <Connect code={code} save={connect} />
      ) : (
        <>
          <p>
            {local
              ? 'Built-in momentum demo · Simulated prices and fills · Separate $10,000 account'
              : mode === 'Paper'
                ? 'OpenMausBot · Mainnet quotes · Simulated fills · Separate $10,000 account'
                : 'OpenMausBot · ' + mode + ' orders · ' + remote.user}
          </p>
          <div className="pilot-grid">
            <section>
              <div className="pilot-card">
                <div className="pilot-quote">
                  <div>
                    <small>BTC-PERP</small>
                    <strong>{price(s.mark)}</strong>
                  </div>
                  {s.prices?.length > 1 && <Spark points={s.prices} color="#38d591" />}
                </div>
                <div className="pilot-numbers">
                  <div>
                    <small>{live ? 'UTC day P&L' : 'Session P&L'}</small>
                    <b className={tint(s.profit)}>{signed(s.profit)}</b>
                  </div>
                  <div>
                    <small>Position</small>
                    <b>{position ? position.side + ' ' + position.size : 'Flat'}</b>
                  </div>
                  <div>
                    <small>Stop</small>
                    <b>{price(position?.stop)}</b>
                  </div>
                </div>
              </div>
              <form className="pilot-fields" onSubmit={(e) => e.preventDefault()}>
                {Object.entries(labels).map(([k, label]) => (
                  <label key={k}>
                    {label}
                    <input
                      type="number"
                      min="0"
                      step="any"
                      disabled={(!local && active) || pending}
                      value={fields[k]}
                      onChange={(e) => edit({ ...limits, [k]: e.target.valueAsNumber || 0 })}
                    />
                  </label>
                ))}
              </form>
              {live && !active && (
                <label>
                  Type {mode} followed by a space and the subaccount address
                  <input value={confirm} onChange={(e) => type(e.target.value)} />
                </label>
              )}
              <div className="pilot-buttons">
                {!active && (
                  <button
                    className="primary"
                    disabled={pending || (!local && !!fault)}
                    onClick={() => act('arm')}
                  >
                    <Play size={15} />
                    {local ? 'Start demo' : 'Arm ' + mode}
                  </button>
                )}
                {active && (
                  <button className="mode" disabled={pending || s.paused} onClick={() => act('pause')}>
                    <Pause size={15} />
                    Pause entries
                  </button>
                )}
                {(active || position) && (
                  <button
                    className="mode red"
                    disabled={pending || s.flatten}
                    onClick={() => act('flatten')}
                  >
                    <Square size={13} />
                    Flatten
                  </button>
                )}
              </div>
              {(error || (!local && fault)) && (
                <p role="alert" className="notice">
                  {error || fault}
                </p>
              )}
              <p>
                {local
                  ? 'The demo checks momentum every 5 seconds while this page is open. Starting a new demo resets its account.'
                  : 'Bots review BTC every two minutes while the server runs. Arming starts paid model calls and permits automatic entries and exits. Pausing keeps exits active.'}
              </p>
            </section>
            <section className="pilot-log">
              <b>Decision log</b>
              {s.thinking && <p>Waiting for MausBots…</p>}
              {!s.events?.length && <p>Decisions, risk checks and fills appear here.</p>}
              {s.events?.map(({ at, action, reason }, i) => (
                <article key={at + '-' + i}>
                  <Avatar
                    size={32}
                    color={
                      ['Alert', 'Risk', 'Veto', 'Approved'].includes(action)
                        ? 'purple'
                        : action === 'Hold' || action === 'Strategist'
                          ? 'orange'
                          : 'blue'
                    }
                  />
                  <div>
                    <time>{new Date(at).toLocaleTimeString()}</time>
                    <b>{action}</b>
                    <p>{reason}</p>
                  </div>
                </article>
              ))}
            </section>
          </div>
        </>
      )}
    </div>
  )
}

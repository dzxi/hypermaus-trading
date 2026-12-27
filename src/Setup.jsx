import React, { useState, useEffect } from 'react'
import { ArrowRight, Check, Radio, Users, ChartCandlestick } from 'lucide-react'
import { Modal, Avatar, roleColors } from './ui'
import { usd } from './desk'

const flag = 'hypermaus-setup-v1'
const desktop = !!window.chrome?.webview
export function firstDialog() {
  try {
    return localStorage.getItem(flag) === 'done' ? '' : 'Setup'
  } catch {
    return 'Setup'
  }
}
export function rememberSetup(done) {
  try {
    if (done) localStorage.setItem(flag, 'done')
    else localStorage.removeItem(flag)
    return true
  } catch {
    return false
  }
}

export function Account({ network, user, apply }) {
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
        {['Mainnet', 'Testnet', 'Paper'].map((n) => (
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
            {choice === 'Mainnet' ? 'Mainnet shows real markets.' : 'Testnet shows practice markets.'}
            {' '}Leave the address blank for charts only. To see balances and trades, open{' '}
            <a href={choice === 'Mainnet' ? 'https://app.hyperliquid.xyz/trade' : 'https://app.hyperliquid-testnet.xyz/trade'} target="_blank" rel="noreferrer">
              Hyperliquid {choice}
            </a>, select your account and copy its public 0x address here.
          </p>
          <label>
            Public account address (optional)
            <input
              placeholder="0x…"
              pattern="0x[a-fA-F0-9]{40}"
              title="Enter a 42-character public address"
              value={address}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <p>
            Use your main account or subaccount, not an agent wallet. HyperMaus sends the address to
            Hyperliquid for this tab only. Only standard perpetuals are shown. Never enter a private
            key, seed phrase or API key. No signing or orders.
          </p>
        </>
      )}
      <button className="primary">{choice === 'Paper' ? 'Use paper account' : 'View ' + choice}</button>
    </form>
  )
}
export function Connect({ code, save, initialCode = '' }) {
  const [pin, set] = useState(desktop ? 'desktop' : initialCode),
    [error, warn] = useState(''),
    [pending, wait] = useState(false)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget
        wait(true)
        try {
          const r = await fetch('/api/messages', { headers: { 'X-Desk-Code': pin.trim() } })
          if (!r.ok) throw Error(await r.text())
          if (form.isConnected) save(pin.trim())
        } catch (err) {
          warn(err.message)
        } finally {
          wait(false)
        }
      }}
    >
      <p>
        Display bot replies across local OpenMausBot conversations, including non-trading threads. The
        feed refreshes every 10 seconds. Chat opens individual threads, including your messages. Sending uses the bot’s configured AI provider and tools. Keep credentials out of chat.
      </p>
      {code ? (
        <button type="button" className="primary" onClick={() => save('')}>
          Disconnect local feed
        </button>
      ) : (
        <>
          {!desktop && <label>
            Local feed code
            <input
              type="password"
              autoComplete="off"
              required
              placeholder="Code from the server window"
              value={pin}
              onChange={(e) => set(e.target.value)}
            />
          </label>}
          <p>
            {!desktop && 'Enter the code printed in the HyperMaus Trading window. '}
            This connection ends when you reload or close the desk.
          </p>
          {error && (
            <p className="red" role="alert">
              {error}
            </p>
          )}
          <button className="primary" disabled={pending}>Show local messages</button>
        </>
      )}
    </form>
  )
}

const steps = ['Welcome', 'Trading team', 'Bot messages', 'Hyperliquid', 'Review']
const running = state => state === 'previewing' || state === 'installing'

export function Setup({ network, user, code, connect, applyAccount, d, done }) {
  const [step, go] = useState(0)
  const [pin, edit] = useState(code)
  const [job, setJob] = useState({})
  const [error, warn] = useState('')
  const [pending, wait] = useState(false)
  const busy = running(job.state) || pending
  const review = job.state === 'review'
  const installed = job.state === 'installed'

  async function run(action) {
    wait(true)
    warn('')
    try {
      const headers = { 'X-Desk-Code': pin.trim() }
      if (action) headers['X-Setup-Action'] = action
      if (action === 'install') headers['X-Plan-Id'] = job.id
      const response = await fetch('/api/setup', { method: action ? 'POST' : 'GET', headers })
      if (!response.ok) throw Error((await response.text()) || 'Restart HyperMaus and try again.')
      setJob(await response.json())
    } catch (e) {
      setJob({})
      warn(e.message)
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    if (!running(job.state)) return
    const timer = setTimeout(() => run(), 800)
    return () => clearTimeout(timer)
  }, [job])

  const next = () => go(step + 1)
  const status = d.paper ? 'Simulated portfolio' : d.error ? 'Connection failed' :
    !d.m || (user && d.account.equity == null) ? 'Connecting…' :
    user ? usd(d.account.equity) + ' • Perps' : 'Markets only'

  return (
    <Modal key={step} title={'Desk setup · ' + (step + 1) + ' of ' + steps.length} close={busy ? undefined : done}>
      <div className="guide">
        <div className="progress" aria-hidden="true">
          {steps.map((s, i) => <i key={s} className={i <= step ? 'filled' : ''} />)}
        </div>
        {step === 0 && <>
          <div className="welcome">
            <img src="/mouse.svg" width="65" alt="" />
            <h2>Welcome to HyperMaus Trading</h2>
            <p>Follow live Hyperliquid markets, track a trading account and read your agents’ decisions. Return to setup anytime from Settings.</p>
          </div>
          <div className="roadmap">
            <div><Users/><span><b>Build your team</b>Preview seven OpenMausBot roles before installing.</span></div>
            <div><Radio/><span><b>Message your bots</b>Chat directly or follow replies in one feed.</span></div>
            <div><ChartCandlestick/><span><b>Choose your market</b>Follow live charts, positions, fills and account performance.</span></div>
          </div>
        </>}
        {step === 1 && <>
          <h2>Set up your trading team</h2>
          <p>Start <a href="https://www.openmausbot.com/download" target="_blank" rel="noreferrer">OpenMausBot Desktop</a> on Windows and install <a href="https://nodejs.org/download/" target="_blank" rel="noreferrer">Node.js 24.2+</a>. Preview runs the same installer as Setup.cmd without changing your bots.</p>
          {!job.output && <div className="roster">
            {Object.entries(roleColors).map(([role, color]) => <div key={role}><Avatar color={color} size={28}/>{role}</div>)}
          </div>}
          <p>Desk Lead coordinates HyperMaus Trading Floor with five other bots. Trade Reviewer works separately. All seven use Ask approval for market research and trade review.</p>
          {job.output && <pre tabIndex={0} aria-label="Setup output">{job.output}</pre>}
          {review && <p>Check for matching names. Installing can update existing bots. Approve the matching sign-in request in OpenMausBot when prompted.</p>}
          {job.state === 'installing' && <p role="status">Check OpenMausBot for a sign-in request. Match the code above before approving.</p>}
          {installed ? <p className="green" role="status"><Check size={15}/> Team installed. Open HyperMaus Trading Floor in OpenMausBot.</p> :
          <form onSubmit={e => {e.preventDefault(); if (!busy) run(review ? 'install' : 'preview')}}>
            {!desktop && !review && <label>Private code from the HyperMaus window
              <input type="password" required autoComplete="off" value={pin} onChange={e=>edit(e.target.value)} disabled={busy}/>
            </label>}
            {(error || job.state === 'failed') && <p role="alert" className="red">{error || 'Setup stopped. Check the output above, then preview again to see what remains.'}</p>}
            <button className="primary" disabled={busy}>
              {busy ? (job.state === 'installing' ? 'Installing…' : 'Working…') : review ? 'Sign in and install team' : 'Preview team'}
            </button>
          </form>}
        </>}
        {step === 2 && <>
          <h2>Connect your bot feed</h2>
          <Connect code={code} initialCode={pin} save={value => {connect(value); next()}} />
        </>}
        {step === 3 && <>
          <h2>Choose a trading mode</h2>
          <p>Use Mainnet to follow real trades. Choose Testnet for a test account or Paper for offline practice.</p>
          <Account network={network} user={user} apply={(n, u) => {applyAccount(n, u); next()}} />
        </>}
        {step === 4 && <>
          <h2>Review your desk</h2>
          <div className="details" role="status">
            <p>Team installer <b>{installed ? 'Installed' : 'Skipped'}</b></p>
            <p>Bot feed <b>{code ? d.feedError ? 'Unavailable' : 'Local' : d.paper ? 'Sample replies' : 'Off'}</b></p>
            <p>{network} <b>{status}</b></p>
          </div>
          {d.error && <p className="red" role="alert">{d.error}</p>}
          {d.feedError && <p className="red" role="alert">{d.feedError}</p>}
          {!d.paper && user && d.account.equity === 0 && <p>Zero balance? Check the network and account address. Spot balances are excluded.</p>}
          <p>Use Settings to change connections or reset setup. Your paper history stays on this device. The feed and public address are only used for this session.</p>
        </>}
        <div className="actions">
          <button disabled={busy} onClick={step ? () => go(step - 1) : done}>{step ? 'Back' : 'Skip setup'}</button>
          {step !== 3 && <button disabled={busy} className={step === 0 || step === 4 || installed && step === 1 ? 'primary' : ''} onClick={step === 4 ? done : next}>
            {step === 0 ? 'Get started' : step === 4 ? 'Open dashboard' : installed && step === 1 || step === 2 && code ? 'Continue' : 'Skip for now'} <ArrowRight size={15}/>
          </button>}
        </div>
      </div>
    </Modal>
  )
}

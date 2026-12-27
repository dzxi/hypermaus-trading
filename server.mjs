import { createServer } from 'node:http'
import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { homedir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import * as sea from 'node:sea'
import { createInterface } from 'node:readline'

const packaged = sea.isSea()
const pin = randomBytes(8).toString('hex')
let port = 4317
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}
export function messages(dir) {
  const db = new DatabaseSync(join(dir, 'messages.db'), { readOnly: true })
  try {
    const names = new Map(),
      threads = new Map()
    for (const file of ['bots', 'groups']) {
      for (const item of JSON.parse(readFileSync(join(dir, file + '.json'), 'utf8'))) {
        const author = { bot: item.name, color: item.color }
        names.set(item.id, author)
        for (const t of [item, ...(item.tasks || [])]) threads.set(t.threadId, author)
      }
    }
    return db
      .prepare(
        `SELECT id,at,text,thread_id,json_extract(json,'$.botId') AS botId
      FROM messages WHERE role='bot' AND kind IN ('text','options','digest') AND length(text)>0 ORDER BY at DESC`,
      )
      .all()
      .map(({ id, at, text, thread_id, botId }) => ({
        id,
        at,
        text,
        ...(names.get(botId) ?? threads.get(thread_id) ?? { bot: 'MausBot' }),
      }))
  } finally {
    db.close()
  }
}

const server = createServer((req, res) => {
  const send = (status, body = '', type = 'text/plain') => {
    res.writeHead(status, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://api.hyperliquid.xyz https://api.hyperliquid-testnet.xyz; frame-ancestors 'none'; base-uri 'none'",
    })
    res.end(body)
  }
  if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)) return send(403)
  const file = req.url.split('?')[0]
  if (file === '/api/setup') {
    if (req.headers['x-desk-code'] !== pin) return send(403, 'Check the code in the HyperMaus window.')
    if (req.method === 'POST') {
      if (req.headers.origin !== 'http://' + req.headers.host) return send(403)
      const action = req.headers['x-setup-action']
      if (action !== 'preview' && action !== 'install') return send(400)
      if (busy()) return send(409, 'Another setup is running. Wait for it to finish.')
      try {
        if (action === 'install' && (
          setup.state !== 'review' || req.headers['x-plan-id'] !== setup.id ||
          Date.now() >= setup.expires || !manifest.equals(readFileSync(join(deskDir(), 'hypermaus.local.json')))
        )) return send(409, 'The plan changed or expired. Preview again.')
        runSetup(action)
      } catch {
        return send(500, 'Could not prepare the desk files. Check folder access and preview again.')
      }
    } else if (req.method !== 'GET') return send(405)
    return send(200, JSON.stringify(setup), 'application/json')
  }
  if (req.method !== 'GET') return send(403)
  if (file === '/api/messages') {
    if (req.headers['x-desk-code'] !== pin)
      return send(403, 'Enter the current MausBot code printed in the server window.')
    try {
      return send(200, JSON.stringify(messages(join(homedir(), '.openmausbot'))), 'application/json')
    } catch {
      return send(
        503,
        'Cannot read the local OpenMausBot message store. Check the installation and permissions.',
      )
    }
  }
  if (file !== '/' && file !== '/mouse.svg' && !/^\/assets\/[\w.-]+$/.test(file)) return send(404)
  try {
    const path = 'dist' + (file === '/' ? '/index.html' : file)
    const data = packaged
      ? Buffer.from(sea.getAsset(path))
      : readFileSync(new URL(path, import.meta.url))
    send(200, data, types[extname(path)])
  } catch {
    send(404)
  }
})

let setup = { state: 'idle' }
let manifest, consoleSetup
const busy = () => consoleSetup || setup.state === 'previewing' || setup.state === 'installing'
const deskDir = () => packaged ? join(process.env.LOCALAPPDATA, 'HyperMaus Trading', 'desk') : import.meta.dirname

function prepareDesk() {
  if (!packaged) return
  for (const asset of sea.getAssetKeys()) {
    if (!asset.startsWith('desk/')) continue
    const file = join(deskDir(), asset.slice(5))
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, new Uint8Array(sea.getAsset(asset)))
  }
}

function runSetup(action) {
  const preview = action === 'preview'
  if (preview) prepareDesk()
  const script = packaged ? 'setup.cmd' : 'Set up MausBot.cmd'
  const flag = preview ? '--web-preview' : '--web-install'
  const child = spawn(process.env.ComSpec, ['/d', '/c', 'call', '"' + script + '"', flag], {
    cwd: deskDir(), windowsHide: true, windowsVerbatimArguments: true, stdio: ['ignore', 'pipe', 'pipe'],
  })
  setup = { state: preview ? 'previewing' : 'installing', output: '' }
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8')
    stream.on('data', chunk => { setup.output += chunk })
  }
  child.on('error', () => { setup.output += 'Could not launch Windows setup.' })
  child.on('close', code => {
    setup.state = 'failed'
    if (code !== 0) return
    if (!preview) {
      setup.state = 'installed'
      return
    }
    try {
      manifest = readFileSync(join(deskDir(), 'hypermaus.local.json'))
      setup.id = randomBytes(16).toString('hex')
      setup.expires = Date.now() + 300000
      setup.state = 'review'
    } catch {
      setup.output += 'Could not read the generated team file.'
    }
  })
}

function setupTeam() {
  prepareDesk()
  setup = { state: 'idle' }
  const child = spawn(process.env.ComSpec, ['/d', '/c', 'setup.cmd'], { cwd: deskDir(), stdio: 'inherit' })
  consoleSetup = true
  child.on('close', () => { consoleSetup = false })
  child.on('error', (error) => console.error('Could not launch team setup.', error.message))
}

if (packaged || import.meta.main) {
  if (process.argv.includes('--desktop')) {
    process.stdin.on('end', () => process.exit())
    process.stdin.resume()
  }
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE' && port < 4320) server.listen(++port, '127.0.0.1')
    else throw error
  })
  server.on('listening', () => {
    const url = 'http://127.0.0.1:' + port
    if (
      process.platform === 'win32' &&
      (packaged || process.argv.includes('--open')) &&
      !process.argv.includes('--no-open')
    )
      execFile(
        join(process.env.SystemRoot, 'System32', 'rundll32.exe'),
        ['url.dll,FileProtocolHandler', url],
        (error) => {
          if (error) console.log('Open the local address above in your browser.')
        },
      )
    console.log('HyperMaus Trading   ' + url)
    console.log('Private local MausBot setup and feed code (changes on restart): ' + pin)
    console.log('Keep this window open while using the dashboard. Press Ctrl+C to exit.')
    if (packaged && process.stdin.isTTY) {
      console.log('To set up the seven OpenMausBot roles, type setup and press Enter.')
      const input = createInterface({ input: process.stdin, output: process.stdout })
      input.on('SIGINT', () => process.exit())
      input.on('line', (line) => {
        if (line.trim().toLowerCase() !== 'setup') return
        if (busy()) return console.log('Web setup is running. Wait for it to finish.')
        input.close()
        try {
          setupTeam()
        } catch (error) {
          console.error('Could not prepare the desk.', error.message)
        }
      })
    }
  })
  server.listen(port, '127.0.0.1')
}

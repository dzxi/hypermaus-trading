import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

if (
  process.platform !== 'win32' ||
  process.arch !== 'x64' ||
  Number(process.versions.node.split('.')[0]) < 26
) {
  throw Error('Build the Windows x64 release using Node.js 26 or later on Windows.')
}

mkdirSync('release', { recursive: true })
const assets = { 'desk/setup.cmd': 'Set up MausBot.cmd', 'desk/team.mjs': 'team.mjs' }
function include(folder, prefix) {
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const file = join(entry.parentPath, entry.name)
    const name = relative(folder, file).split(sep).join('/')
    assets[prefix + '/' + name] = file
  }
}
include('dist', 'dist')
const manual = 'node_modules/hypergrok-trading-desk'
include(manual, 'desk/' + manual)

const licenseUrl = 'https://raw.githubusercontent.com/nodejs/node/' + process.version + '/LICENSE'
const response = await fetch(licenseUrl, { signal: AbortSignal.timeout(30000) })
if (!response.ok) throw Error('Could not retrieve the Node.js license: ' + response.status)
const notices = [
  'Node.js ' + process.version,
  await response.text(),
  'TradingView Lightweight Charts™ © 2026 TradingView, Inc. https://www.tradingview.com/',
]
for (const file of [
  'third-party/OpenMausBot/NOTICE',
  'third-party/OpenMausBot/LICENSE',
  'third-party/fancy-canvas/LICENSE',
  ...[
    'react',
    'react-dom',
    'scheduler',
    'lucide-react',
    '@fontsource-variable/inter',
    'lightweight-charts',
    'hypergrok-trading-desk',
  ].map((name) => 'node_modules/' + name + '/LICENSE'),
]) {
  notices.push(file, readFileSync(file, 'utf8'))
}
writeFileSync('release/ThirdPartyNotices.txt', notices.join('\n\n'))
assets['ThirdPartyNotices.txt'] = 'release/ThirdPartyNotices.txt'
const config = {
  main: 'server.mjs',
  mainFormat: 'module',
  output: 'release/HyperMaus-Trading-win-x64.exe',
  disableExperimentalSEAWarning: true,
  assets,
}
writeFileSync('release/sea.json', JSON.stringify(config, null, 2))
execFileSync(process.execPath, ['--build-sea', 'release/sea.json'], { stdio: 'inherit' })

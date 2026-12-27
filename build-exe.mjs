import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'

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
const sdk = 'release/webview-sdk'
const version = '1.0.3537.50'
const zip = 'release/webview2.' + version + '.zip'
if (!existsSync(zip)) {
  const pkg = await fetch('https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/' +
    version + '/microsoft.web.webview2.' + version + '.nupkg')
  if (!pkg.ok) throw Error('Could not fetch WebView2 SDK')
  writeFileSync(zip, Buffer.from(await pkg.arrayBuffer()))
}
if (createHash('sha256').update(readFileSync(zip)).digest('hex') !==
  '5ea526bbd728adda0da4d31219267e96460494a427e4894c4e09d9f320f4b9aa')
  throw Error('Unexpected WebView2 SDK checksum')
mkdirSync(sdk, { recursive: true })
execFileSync('tar.exe', ['-xf', zip, '-C', sdk])
const notices = [
  'Microsoft WebView2 SDK ' + version,
  readFileSync(sdk + '/LICENSE.txt', 'utf8'),
  readFileSync(sdk + '/NOTICE.txt', 'utf8'),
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
await build({
  entryPoints: ['server.mjs'], bundle: true, platform: 'node', format: 'esm',
  outfile: 'release/server.mjs', legalComments: 'inline',
})
const config = {
  main: 'release/server.mjs',
  mainFormat: 'module',
  output: 'release/desk.exe',
  disableExperimentalSEAWarning: true,
  assets,
}
writeFileSync('release/sea.json', JSON.stringify(config, null, 2))
execFileSync(process.execPath, ['--build-sea', 'release/sea.json'], { stdio: 'inherit' })
const managed = ['Core', 'WinForms'].map(name => sdk + '/lib/net462/Microsoft.Web.WebView2.' + name + '.dll')
execFileSync(join(process.env.SystemRoot, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'), [
  '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/win32icon:HyperMaus.ico',
  '/out:release/HyperMaus-Trading-win-x64.exe',
  ...managed.map(file => '/reference:' + file),
  ...[...managed, sdk + '/runtimes/win-x64/native/WebView2Loader.dll', config.output].map(file => '/resource:' + file + ',' + basename(file)),
  'desktop.cs',
], { stdio: 'inherit' })

# HyperMaus Trading

A Windows trading desk for following real Hyperliquid markets, positions, fills and account performance alongside your OpenMausBot agents’ decisions. Review what your agents proposed and compare it with what actually filled on the exchange.

![HyperMaus Trading showing live BTC perpetuals on Hyperliquid Mainnet](docs/dashboard.jpg)

## Get started on Windows

1. Download **HyperMaus-Trading-win-x64.exe** and double-click it. The desktop app uses Microsoft Edge WebView2 and opens in its own window. [Download the latest release](https://github.com/dzxi/hypermaus-trading/releases/latest)
2. In **Desk setup**, preview the seven OpenMausBot roles. To install them, run OpenMausBot Desktop and have Node.js 24.2 or later on your PATH. Review the plan before applying it, then approve the matching sign-in request in OpenMausBot.
3. Turn on **Bot messages** to follow local agent replies. This optional feed includes replies from other local OpenMausBot conversations.
4. Select **Mainnet** and paste the public address of your Hyperliquid main account or subaccount. Leave it blank for charts only. Keep your seed phrase, private keys and API credentials out of the desk. [Hyperliquid account address guidance](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint)

Open **Settings → Reset setup** to walk through the connections again. The Windows download is unsigned. You can compare its SHA-256 hash with **SHA256SUMS.txt** on the release page.

![The desktop setup guide showing the seven OpenMausBot roles](docs/setup.jpg)

## Use the desk

- **Markets and account performance** show live candles, standard perpetuals equity, open positions, open orders and recent fills. Market data refreshes about every 15 seconds and account data about every 30 seconds. Use Testnet for a test account. Paper mode is available for offline practice.
- **Agent decisions** appear in the Bots tab. The desk team uses ticket IDs to record proposals, risk decisions and reviews. Exchange fills are shown at the account level. Match a fill to its ticket before attributing a result to an agent.
- **Execution** happens in your Hyperliquid trading interface or your separately configured execution workflow. HyperMaus monitors exchange data through public, read-only requests. The bundled agents prepare and review trade plans.
- **Local feed** reads bot replies from the Windows user’s OpenMausBot message database and refreshes every ten seconds. Public addresses and feed connections apply to the current session. Spot balances and builder-deployed markets are outside the account view. [Hyperliquid perpetuals data](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals)

## Run from source

Install Node.js 24.2 or later. Double-click **Setup.cmd** to start the dashboard or run the team installer. The browser version uses the private code printed in the terminal for local setup and the bot feed.

Run `npm ci --ignore-scripts` and `npm test` to test a clean checkout. To build the Windows desktop EXE, run `npm run build:exe` on Windows x64 with Node.js 26 or later. The build retrieves the matching Node license and a pinned Microsoft WebView2 SDK. The EXE, notices and build files are written to `release/`.

## Credits

Based on the HyperGrok Trading Desk by Andrew Wilkinson and Galleon Labs, pinned to 1.11.2. Bot portraits come from OpenMausBot. Charts use TradingView Lightweight Charts™. [HyperGrok Trading Desk](https://github.com/galleonlabs/hypergrok-trading-desk) · [OpenMausBot artwork notices](third-party/OpenMausBot/NOTICE) · [TradingView](https://www.tradingview.com/)

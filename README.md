# HyperMaus Trading

A local Hyperliquid terminal for OpenMausBot. Starts in **paper trading** with sample conversations, simulated quotes, and a practice portfolio. The app contains no exchange signer and never submits an exchange order.

## Windows x64 download

Download **HyperMaus-Trading-win-x64.exe** from the [latest release](https://github.com/dzxi/hypermaus-trading/releases/latest) and double-click it. The EXE includes the dashboard and its Node.js runtime. It opens your default browser and prints a local URL and a private feed code. Leave the console open while using the app. Press Ctrl+C to stop it.

For the optional seven-role desk, install Node.js 24.2 or later and open OpenMausBot Desktop. Type `setup` in the EXE window and press Enter. The installer extracts the desk manuals to `%LOCALAPPDATA%\HyperMaus Trading\desk` and previews the changes before sign-in. Keep that folder for the bots to use.

The Windows executable is unsigned. Compare the output of `Get-FileHash .\HyperMaus-Trading-win-x64.exe` with the release checksum to verify your download.

## Run from source on Windows

1. Clone this repository or choose **Code → Download ZIP** on GitHub and extract it.
2. Install [Node.js](https://nodejs.org/download/) 24.2 or later with npm.
3. Double-click **Setup.cmd** and choose **1. Start the trading dashboard**. The first run installs the locked dependencies, builds the app and opens it in your browser. Keep the terminal open to run the app and find your local feed code.
4. To install the desk team, open OpenMausBot Desktop and choose **2. Install the seven MausBot desk roles** in **Setup.cmd**. The installer previews its changes before it asks you to sign in and apply them.

**Start HyperMaus.cmd** launches the dashboard directly on subsequent runs. The first available port from 4317 through 4320 is used. A second launch can open a separate paper portfolio.

For a clean checkout, run `npm ci --ignore-scripts` followed by `npm start`. Use the browser URL printed by that server. Run `npm test` to check the simulator, feed reader and account adapter.

To build the EXE from source, use Node.js 26 x64 on Windows and run `npm run build:exe` after installing the locked dependencies. The build retrieves the matching Node.js license and writes the EXE and notices to `release/`.

## Read your bots

1. In the dashboard, open **Bots → Connect OpenMausBot**.
2. Enter the private code printed in the matching terminal. Keep this code private. Anyone on the computer with that code can read the feed while that server runs.
3. Search all replies or choose one bot. Use **Manage OpenMausBot** to disconnect. Refreshing the tab also disconnects it.

This optional integration reads the Windows user's `~/.openmausbot/messages.db` in read-only mode and resolves names from `bots.json` and `groups.json`. It includes bot text, options with text and digests across conversations, including unrelated chats. It excludes user prompts, tools, attachments and system activity. Replies stay local and refresh every ten seconds. It depends on the installed desktop database format. The dashboard neither sends prompts nor treats a message as an order. Use OpenMausBot itself to talk to the team.

## Set up the desk

With OpenMausBot Desktop running, open **Set up MausBot.cmd**. It prepares a machine-specific team file, checks the plan, and waits for confirmation before login and installation. Check for any existing bots with matching names. The setup uses the CLI included with the installed Windows desktop app. With a separate OpenMausBot CLI you can instead run the following commands in this folder.

```sh
npm run team
openmausbot team apply hypermaus.local.json --dry-run
```

After reviewing the proposed changes, use `openmausbot login` and `openmausbot team apply hypermaus.local.json` to install. The seven bots have Ask approval, local workspace access and research-only instructions. Six join **HyperMaus Trading Floor**. Trade Reviewer works separately. The instructions point to the installed desk manuals, so keep the project and its dependencies in place. Recreate the team file if you move the project.

Ask Desk Lead for a BTC brief or ask Risk Manager to review a hypothetical entry and stop. The bundled research scripts require Python 3.9 or later. For example, from the project root run `python node_modules/hypergrok-trading-desk/scripts/opening_bell.py --coin BTC`. Desk instructions guide a bot's behavior. Keep credentials out of its workspace.

## Use the terminal

- **Markets** switches the chart. Select a position or a fill to open its market. Scroll to zoom, drag to pan and hover for prices. Chart times use UTC. Messages and trade history use local time. The chart marks up to four recent trade candles. Buy arrows point up and sell arrows point down. When multiple trades share a candle only the latest is marked.
- **New trade** previews a simulated 1× position with a stop. Confirm to use the reviewed quote. Only one position per market is supported. Stops are evaluated against sampled paper marks while the page is running in paper mode. An inactive tab can miss a move. Practice results exclude fees, funding, slippage and liquidation. Quotes, historical candles and the practice equity curves are illustrative. Paper trades persist in local browser storage.
- **Paper trading → Mainnet** or **Testnet** loads public markets. Add a public master or sub-account address to watch standard perpetuals equity, open positions, open orders and recent fills. Never enter a private key. The browser sends the address directly to Hyperliquid and holds it in the tab. Markets refresh around every 15 seconds and account data every 30 seconds. The chart uses candle closes while the header shows mark price. Win rate counts nonzero closed P&L fills before fees, including partial closes. A wallet can include trades placed outside MausBot. The feed does not infer which bot placed a trade.
- A failed network read shows an error. No simulated quotes are substituted in live mode. The desktop account view excludes spot and builder-deployed markets. See the [Hyperliquid info endpoint](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint) and [perpetuals API](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals).

## Credits

The bot portraits are the [small cursor faces from OpenMausBot](https://github.com/milind-soni/OpenMausBot/tree/main/docs/screenshots/site/faces). The HyperMaus mark reinterprets the cursor with a mint finish and three candlesticks. See the [artwork notices](third-party/OpenMausBot/NOTICE) and [license](third-party/OpenMausBot/LICENSE).

Based on [HyperGrok Trading Desk](https://github.com/galleonlabs/hypergrok-trading-desk) by Andrew Wilkinson and Galleon Labs, pinned to 1.11.2 via npm. Its [MIT license](node_modules/hypergrok-trading-desk/LICENSE) is included in the package. Charting uses [TradingView Lightweight Charts™](https://www.tradingview.com/) © 2026 TradingView, Inc., under the [Apache 2.0 license](node_modules/lightweight-charts/LICENSE).

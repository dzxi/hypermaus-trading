# HyperMaus Trading

A Windows trading desk for following real Hyperliquid markets, positions, fills and account performance alongside your OpenMausBot agents’ decisions. Review what your agents proposed and compare it with what actually filled on the exchange.

![HyperMaus Trading showing live BTC perpetuals on Hyperliquid Mainnet](docs/dashboard.jpg)

## Get started on Windows

1. Download **HyperMaus-Trading-win-x64.exe** and double-click it. The desktop app uses Microsoft Edge WebView2 and opens in its own window. [Download the latest release](https://github.com/dzxi/hypermaus-trading/releases/latest)
2. In **Desk setup**, preview the seven OpenMausBot roles. To install them, run OpenMausBot Desktop and have Node.js 24.2 or later on your PATH. Review the plan before applying it, then approve the matching sign-in request in OpenMausBot.
3. Turn on **Bot messages** to follow local agent replies and open direct chats. This optional feed includes replies from other local OpenMausBot conversations.
4. Select **Mainnet** and paste the public address of your Hyperliquid main account or subaccount. Leave it blank for charts only. Keep your seed phrase, private keys and API credentials out of the desk. [Hyperliquid account address guidance](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint)

Open **Settings → Reset setup** to walk through the connections again. The Windows download is unsigned. You can compare its SHA-256 hash with **SHA256SUMS.txt** on the release page.

![The desktop setup guide showing the seven OpenMausBot roles](docs/setup.jpg)

## Use the desk

- **Markets and account performance** show live candles, standard perpetuals equity, open positions, open orders and recent fills. Market data refreshes about every 15 seconds and account data about every 30 seconds. Use Testnet for a test account. Paper mode is available for offline practice.
- **Agent decisions** appear in the Bots tab. The desk team uses ticket IDs to record proposals, risk decisions and reviews. Exchange fills are shown at the account level. Match a fill to its ticket before attributing a result to an agent.
- **Autopilot** runs a separate BTC-PERP session. Dashboard addresses are for monitoring. Only a configured, explicitly armed Autopilot session can send exchange orders.
- **Local feed** reads bot replies from the Windows user’s OpenMausBot message database and refreshes every ten seconds. Public addresses and feed connections apply to the current session. Spot balances and builder-deployed markets are outside the account view. [Hyperliquid perpetuals data](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals)

## Autopilot

Open **Autopilot** from the top bar. Each mode has its own account and controls.

- **Demo** runs a built-in momentum rule against a synthetic BTC tape in the page. Open the desk with the URL fragment `#autopilot` to start the demo directly.
- **Paper** uses public Hyperliquid mainnet quotes and a separate $10,000 simulation. Connect OpenMausBot, install one Strategist and one Risk Manager, and sign in to the CLI. The Strategist chooses Long, Short, Hold or Close every two minutes. The Risk Manager must approve entries. Both run fresh CLI jobs and can incur model charges. Paper fills include the configured adverse slippage and a simulated 4.5 bps fee per side.
- **Testnet or Mainnet** becomes available after connecting with the desk code when the server has a configured API wallet. Set `HYPERMAUS_NETWORK` to the exact network name, `HYPERMAUS_SUBACCOUNT` to a dedicated flat, funded Hyperliquid subaccount address and `HYPERMAUS_AGENT_KEY` to an authorized 0x-prefixed API wallet private key in the server process environment. Use a separate agent per network. Keep the master key out of the desk. The Node server signs in process and removes the key from its environment before launching CLI jobs. Use a separate OS identity for bots with shell access. Run only one execution service per account.

Choose the limits and check the selected network and subaccount before arming. Each entry uses the smaller of the position cap, remaining risk budget adjusted for costs and 95% of equity. The exchange's margin settings apply. The engine submits a bounded immediate-or-cancel BTC order paired with a reduce-only stop. It checks positions and stops every five seconds and attempts a reduce-only exit if protection is missing. Gaps, slippage, partial fills and outages can exceed the limits. Check the exchange after an alert or interrupted session. Exercise the full workflow on Testnet before funding a live account.

**Pause entries** lets the bots manage exits. **Flatten** pauses entries and attempts to close the position. Closing the panel or disconnecting the feed leaves the server running. Stopping the server ends monitoring. A restart requires fresh arming with a flat account. The local SQLite journal in `~/.hypermaus-pilot.db` tracks decisions and the first observed equity per UTC day. Live P&L includes any deposits or withdrawals since that observation.

## Scan, plan and ask a bot

1. In **Markets**, sort perpetuals by mark, daily change, dollar volume, hourly funding or open interest. Select a row to chart it. Open interest is the exchange quantity multiplied by mark price. Paper markets omit this field.
2. Choose **Plan** to model a long or short ladder. Adjust the entry range, level count, protective stop, dollar risk budget and estimated round-trip costs. The planner divides the budget by the distance from average entry to stop plus costs per unit, then splits that quantity equally across levels. The estimate assumes all entries fill and the stop fills exactly. It ignores leverage, liquidation, funding and lot sizes. Actual losses can exceed the budget.
3. **Draft risk review** opens an editable message for Risk Manager. Check the selected bot and conversation before sending. The planner uses a snapshot and never submits orders.

## Message your MausBots

Open **Bots → Message a bot** or use the shortcut below the dashboard feed. Select a bot or task and type a message. Enter sends and Shift+Enter adds a line. Market brief and risk check buttons draft questions with the selected market and network. OpenMausBot stores the conversation. Chat refreshes the latest 80 text, options and digest messages every three seconds. The aggregate feed still excludes user messages.

Sending uses the [OpenMausBot CLI](https://github.com/milind-soni/OpenMausBot/blob/main/docs/headless-cli.md) bundled with Desktop and the local CLI sign-in from team setup. Run Desktop and keep Node.js 24.2+ on PATH. If sign-in expired, run the following in Windows Command Prompt and approve the matching local sign-in.

```cmd
node "%LOCALAPPDATA%\Programs\openmausbot\resources\server\openmausbot.js" login --scope chat
```

The default local port is 8799. For a different local instance, set `HYPERMAUS_BOT_PORT` to its port and sign in to that instance. Set `HYPERMAUS_CLI` to the absolute path of the CLI JavaScript file for a custom installation. The CLI needs support for `send --bot`, `--task`, `--send-id` and stdin. If delivery is unconfirmed, check Desktop before retrying. Retrying the unchanged message in the same open conversation reuses its send ID.

**Even in Paper mode, sending a message starts real bot work.** A bot may use external models, paid services and tools according to its permissions. Check approvals in Desktop. Keep secrets and private account details out of prompts. Only the message in the composer is sent as prompt text.

The entry planner draws on [NOFX Frontier](https://github.com/NoFxAiOS/nofx) and the conversational workflow draws on [Hummingbot Condor](https://github.com/hummingbot/condor). Use Autopilot for automated execution.

## Run from source

Install Node.js 24.2 or later. Double-click **Setup.cmd** to start the dashboard or run the team installer. The browser version uses the private code printed in the terminal for local setup and the bot feed.

Run `npm ci --ignore-scripts` and `npm test` to test a clean checkout. To build the Windows desktop EXE, run `npm run build:exe` on Windows x64 with Node.js 26 or later. The build retrieves the matching Node license and a pinned Microsoft WebView2 SDK. The EXE, notices and build files are written to `release/`.

## Credits

Based on the HyperGrok Trading Desk by Andrew Wilkinson and Galleon Labs, pinned to 1.11.2. Bot portraits come from OpenMausBot. Charts use TradingView Lightweight Charts™. [HyperGrok Trading Desk](https://github.com/galleonlabs/hypergrok-trading-desk) · [OpenMausBot artwork notices](third-party/OpenMausBot/NOTICE) · [TradingView](https://www.tradingview.com/)

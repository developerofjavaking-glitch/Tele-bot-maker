<div align="center">

<!-- Animated SVG Hero Banner -->
<img src="./assets/hero-animated.svg" alt="Bot Builder Animated Banner" width="100%" />

<br />

<!-- Status & Tech Badges -->
<p>
  <img src="https://img.shields.io/badge/Bot%20Builder-2027-38bdf8?style=for-the-badge&logo=telegram&logoColor=white" alt="Bot Builder" />
  <img src="https://img.shields.io/badge/Node.js-22+-10b981?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/React-19-0ea5e9?style=for-the-badge&logo=react&logoColor=white" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-Ready-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/License-MIT%202027-f59e0b?style=for-the-badge" alt="MIT License 2027" />
</p>

<!-- Animated Typing Headline -->
<a href="#-features">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=18&duration=2600&pause=900&color=38BDF8&center=true&vCenter=true&width=720&lines=Instant+Telegram+Calculator+Bot+with+Inline+Keypad;Auto-Reaction+Bot+for+Telegram+Groups+%26+Channels;Zero+Env+Variables+Needed+%E2%80%94+Set+Token+from+Web;Live+SSE+Telemetry%2C+Chat+Simulator+%26+JS+Export" alt="Typing SVG" />
</a>

</div>

---

## Visual Overview

<div align="center">
  <img src="./assets/bot-builder-banner.jpg" alt="Bot Builder Studio Artwork" width="100%" />
</div>

<br />

<div align="center">
  <img src="./assets/bot-builder-cards.jpg" alt="Calculator Bot and Auto-Reaction Bot Illustration" width="88%" />
  <p><em>Left: Safe Math AST & Inline Keypad Calculator Bot &nbsp;•&nbsp; Right: Group & Channel Auto-Reaction Bot</em></p>
</div>

---

## Live Architecture & Telemetry Animation

<div align="center">
  <img src="./assets/workflow-animated.svg" alt="Bot Builder Animated Workflow" width="100%" />
</div>

<br />

<div align="center">
  <img src="./assets/bot-builder-demo.gif" alt="Bot Builder Live Telemetry GIF Animation" width="520" />
  <p><sub>Real-time SSE telemetry stream &amp; polling loop visualization</sub></p>
</div>

---

## Features

**Bot Builder** lets you launch, test, monitor, and export Telegram bots directly from your browser—**no `.env` file or terminal setup required** when running via the web session.

### 1. 🧮 Telegram Calculator Bot
- **Inline Keypad Calculator**: Interactive Telegram button grid (`AC`, `DEL`, `(`, `)`, `0–9`, `+`, `-`, `×`, `÷`, `=`, `√ sqrt`, `^ pow`, `%`).
- **Direct Chat Solver**: Evaluates equations like `25 * 4 + 10`, `sqrt(144) + 2^4`, `20% of 850`, and `sin(45 deg)`.
- **Multilingual Digits**: Supports **Bengali (`০-৯`)** and **Arabic (`٠-٩`)** numerals automatically.
- **Safe Math AST**: Powered by `mathjs` in an isolated scope with keyword filtering.

### 2. 🔥 Telegram Auto-Reaction Bot
- **Group & Channel Support**: Automatically reacts to every incoming message in groups, supergroups, and channel posts (`channel_post`).
- **Customizable Standard Emoji Pool**: Pick from Telegram-approved standard emojis (`🔥`, `😍`, `❤️`, `👍`, `🤩`, `🎉`, `⚡`, `🥰`, and more) plus optional `is_big` animation.
- **One-Click `/start` Onboarding**: Replies with `➕ Add to Group` (`?startgroup=true`) and `📢 Add to Channel` (`?startchannel=true`) inline buttons and Admin permission instructions.
- **Smart Retry Engine**: Automatically waits `600ms` and retries on `BadRequest` errors when brand-new posts are still registering on Telegram servers.

### 3. 🛠️ Built-in Studio Tools
- **Web Session Runner**: Paste your BotFather token in the web UI and keep your bot online while the tab is open (with mobile Wake Lock support).
- **Live SSE Telemetry & Inspector**: Watch incoming messages, calculations, reactions, latency, and JSON payloads in real time.
- **In-Browser Simulator**: Test both the Calculator keypad and the Reaction Bot `/start` + message reaction preview right inside the browser.
- **Standalone JS Export**: Copy or download ready-to-run `calculator-bot.js` or zero-dependency `reaction-bot.js`.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start Bot Builder (Express + Vite on port 3000)
npm run dev
```

1. Open the web app in your browser.
2. Choose **Calculator Bot** or **Auto-Reaction Bot**.
3. Paste your Telegram Bot Token from `@BotFather` and click **Start Bot & Stream Live Logs**.
4. *(For Reaction Bot)* Add your bot as **Admin** in your Telegram Group or Channel (with **Post Messages** enabled for channels).

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the development server on `0.0.0.0:3000` |
| `npm run build` | Builds the React frontend for production |
| `npm run start` | Runs the production server |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |

---

## License

Released under the [MIT License](./LICENSE) — **Copyright © 2027 Bot Builder**.

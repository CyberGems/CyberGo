<p align="center">
  English · <a href="./README.es.md">Español</a>
</p>

<p align="center">
  <a href="https://github.com/CyberGems/CyberGo">
    <img src="https://cybergems.org/banners/cybergo.png" alt="Tasks, events and reminders, on your PC" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/CyberGems/CyberGo/releases/latest"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FCyberGems%2FCyberGo%2Fmain%2Fpackage.json&query=%24.version&prefix=%20Download%20v&suffix=%20&style=for-the-badge&label=&labelColor=0891B2&color=0891B2" alt="Download latest CyberGo release" /></a>
  <a href="https://github.com/CyberGems/CyberGo/releases"><img src="https://img.shields.io/badge/All%20releases-30363D?style=for-the-badge&logo=github&logoColor=white" alt="All releases" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-2563EB?style=flat-square" alt="Windows 10 and 11" />
  <img src="https://img.shields.io/badge/Framework-Electron-334155?style=flat-square&logo=electron&logoColor=white" alt="Framework: Electron" />
  <img src="https://img.shields.io/badge/Status-alpha-F59E0B?style=flat-square" alt="Alpha status" />
  <img src="https://img.shields.io/badge/License-GPL--3.0--only-334155?style=flat-square" alt="License: GPL-3.0-only" />
</p>

---

<div align="center">

### A private, local-first agenda for tasks, events and reminders on Windows.

</div>

---

## 📑 Table of Contents

- [👋 Introduction](#-introduction)
- [🖼️ Screenshots](#️-screenshots)
- [🔒 Why CyberGo?](#-why-cybergo)
- [✨ Key Features](#-key-features)
- [⬇️ Installation](#️-installation)
- [🧭 Using the App](#-using-the-app)
- [🛠️ Tech Stack & Architecture](#️-tech-stack--architecture)
- [⌨️ Keyboard Shortcuts](#️-keyboard-shortcuts)
- [⭐ Give CyberGo a Star](#-give-cybergo-a-star)
- [❤️ Donate](#️-donate)
- [📄 License](#-license)
- [❓ FAQ](#-faq)
- [🔗 See also](#-see-also)

<details>
<summary><strong>🔗 Related links (outside this README)</strong></summary>

- 🌐 [CyberGo on GitHub](https://github.com/CyberGems/CyberGo) — source code, issues and release notes
- 📚 [Documentation & FAQ — Wiki](https://github.com/CyberGems/CyberGo/wiki) — troubleshooting and deep-dives
- 💾 [Releases](https://github.com/CyberGems/CyberGo/releases) — installers, portable builds and changelog
- 🟣 [CyberGems suite](https://github.com/CyberGems) — all open-source apps

</details>

---

## 👋 Introduction

Most planners ask you to create an account before you can write down a dentist appointment. CyberGo is a local agenda for Windows: type `Dentist 3pm tomorrow` and Quick Add works out the date, the time and the repeat. The interface ships in English, Spanish, German, French, Italian and Portuguese (Brazil), and Quick Add reads phrases in all six languages. Tasks and events live in list or calendar views with reminders, groups and colors, export to CSV or ICS whenever you need them elsewhere, and never leave your PC — with a daily automatic backup in case something goes wrong. Built with **Electron + React + TypeScript**.


- **Privacy:** see [PRIVACY.md](PRIVACY.md). CyberGo does not send your agenda data anywhere. The only automatic connection is the public releases check listed there, and it carries no agenda data.

### 🧪 Alpha notes

- This is an alpha pre-release. Features and data formats may change.
- Keep a recent backup before importing or upgrading.
- The floating update notice previews the release notes and keeps download and installation separate. Open About to check for a new version.
- The installer is not digitally signed yet.
- The visual identity is not finished yet, so the icon and the colors may still change before the first stable release.
- Bug reports and suggestions are welcome through [GitHub Issues](https://github.com/CyberGems/CyberGo/issues).

> 🌐 The interface supports multiple languages. See [Languages and localization](https://github.com/CyberGems/CyberGo/wiki/Languages-and-Localization) for the current list and how to switch.

---

<!-- Screenshots are deferred while CyberGo is an alpha and the app page is unpublished. Keep this heading and the TOC entry. -->

## 🖼️ Screenshots

Screenshots are not published yet. The CyberGo page on cybergems.org is not live during the alpha. See the wiki guides for text documentation.

---

## 🔒 Why CyberGo?

Plenty of planners lock your agenda behind an account and a cloud, or bury it in features you never use. CyberGo gives you **the best of both worlds**: a focused daily planner that stays entirely on your Windows device — no sign-up, no sync, no web dashboard — while still feeling modern and capable.

| Need | Solution |
|---|---|
| Keep your agenda private | Local storage: no account, no cloud, no data upload |
| Plan without friction | Quick Add understands natural phrases in all six interface languages |
| Never miss what matters | Local reminders with snooze, grouping, and per-row actions |
| Stay in control of your data | CSV/ICS import & export, manual backups, and a daily automatic backup with rotating copies |
| A tool that respects you | Free and open source (GPL-3.0-only), no ads, no upsells |

---

## ✨ Key Features

### Planning

- List and calendar views for tasks and events.
- Quick Add understands phrases such as `Pagar el agua cada 30 días` and `Ir al super el 15 de cada mes`.
- The date and the time can be written in any order, in any of the six languages: `Llamar mañana a las 9`, `Dentist 3pm tomorrow` and `Llamar a las 10 mañana` all land on the day and the hour you mean.
- Daily, weekly, monthly, and yearly recurrence, including local date and time parsing.
- Monthly and yearly repetitions keep their calendar day, so a series created on the 31st returns to the 31st.
- Importance, groups, colors, notes, all-day events, and configurable reminders.
- Friendly overdue durations and resizable table columns with persisted widths.

### Notifications

- Dedicated reminder window with snooze, dismiss, open-item, and sound actions.
- Reminders are grouped by day: overdue, today, tomorrow, this week and later.
- A quick filter shows all of them, the overdue ones, the tasks, or the events.
- Every row carries its data in one line, and the color says how late a reminder is.
- Per-row quick actions: snooze ten minutes, mark a task as done, and dismiss.
- Multi-selection with Ctrl+click, by dragging a rectangle over the rows, or with Shift and the arrow keys.
- A "select all" button, and actions that work on the whole selection.
- Full keyboard navigation: arrows to move, Space to mark, Enter to open, Delete to dismiss, Ctrl+A to select all.
- Optional always-on-top behavior.
- Monitor selection, active-monitor mode, position selection, and a demo preview.
- Main window bounds are remembered and restored on the last available monitor.
- The reminder window remembers the size you give it.

### Security and privacy

- Local password or PIN lock screen with recovery code support.
- Access log for successful logins and failed attempts.
- The access log can be disabled and cleared from Security settings.
- Application data is stored locally. CyberGo does not require an account or send agenda data to a server.
- Manual backups, restore, and a daily automatic backup are available from Backup and data settings.
- Passwords and recovery codes are stored as scrypt hashes in the local database. The database file itself is not encrypted, so protect your Windows account and your backups as carefully as the app.

### Data and experience

- CSV and ICS import and export with validation feedback.
- **Automatic daily backup:** CyberGo copies the local database once a day, keeps the last 7 copies by default (adjustable), and lets you restore any of them from Backup and data settings.
- A damaged local database no longer stops the app from starting: the newest usable copy is restored, the damaged file is kept aside, and a notice tells you what had to be done.
- The local database records its own version, so a future update can add fields without breaking an existing installation.
- Dark, gray, and light themes, with a lower-contrast dark theme, and accent tints (Cyan, Blue, Violet, Pink, Rose, Red, Coral, Amber, Green and Silver) that also color the Gray theme.
- Accent intensity from 0 to 100%: 100% is the certified tint and lower values mute it in every theme without changing surfaces. Accent swatches preview the active theme and intensity live and mark the selected tint with a centered check.
- Interface in English, Spanish, German, French, Italian and Portuguese (Brazil), including the settings panel, the reminder window and the tray menu. Quick Add reads natural-language phrases in all six languages.
- Settings panel organized as a drawer with icon navigation, section headings and a search field that filters every tab (Ctrl+F).
- Start with Windows can open the app minimized in the tray, while a manual launch shows the window.
- About dialog with the version, system information, and a one-click diagnostics copy.
- Styled tooltips for explanatory and truncated content.
- Context menus for editable fields in all six UI languages, usable with the keyboard.
- Dialogs keep the focus while they are open and give it back when they close.
- Keyboard-friendly controls, including resizable table columns.

---

## ⬇️ Installation

### 📥 Download

Download the Windows installer or the portable executable from the [latest CyberGo pre-release](https://github.com/CyberGems/CyberGo/releases/latest). The SHA-256 checksums of both files ship next to them as a SHA256SUMS.txt file in the release assets.

The alpha installers are unsigned Windows executables. Windows SmartScreen may display a warning because the file does not yet have code-signing reputation. You can inspect the source, compare the SHA-256 value published with the release, or build the installer yourself.

This alpha targets **Windows 10 and Windows 11, 64-bit**.

### Install

1. Download and run the installer.
2. Start CyberGo from the Start menu.
3. Choose the interface language and select a theme.

### 💼 Portable Edition

No installation wanted? Download `CyberGo-Portable-{version}.exe`, drop it in any folder and run it. Your agenda, backups and settings live in a `data` folder beside the executable, so the whole setup travels on a USB stick. Auto-launch points at the executable you ran, but new versions are downloaded by hand from [Releases](https://github.com/CyberGems/CyberGo/releases/latest); the update notice links there.

### 🛡️ Windows SmartScreen

Windows may show a SmartScreen warning the first time you run the CyberGo installer: this is an unsigned app, so Windows hasn't built reputation for the file yet. This is expected; the source is public so you can inspect exactly what it does.

To continue:

<details>
<summary><strong>See how to run the installer (step by step)</strong></summary>

Windows shows this warning for any installer without a paid code-signing certificate; it does not mean the file is unsafe. Do <strong>not</strong> click "Don't run":

1. Run the `CyberGo.Setup.{version}.exe` installer. Windows may show the blue "Windows protected your PC" dialog.
2. Click the small **More info** link. The expanded dialog shows your installer: `CyberGo.Setup.{version}.exe`.
3. Click **Run anyway**. The installer starts normally.

You can verify the file independently: compare the SHA with the GitHub release, scan it on VirusTotal, or build from source. More details: [SmartScreen guide on the website](https://cybergems.org/download#smartscreen).

</details>

---

## 🧭 Using the App

CyberGo opens to your agenda; **Quick Add** at the top of the main window is the fastest way to capture something.

1. Type a phrase in plain language in **Quick Add** and press `Enter`: `Farmacia en 10 minutos` becomes a task due in ten minutes.
2. Use **New item** when you want to set reminders and other details by hand.
3. Configure reminders, security, backups and monitor placement in **Settings**.

The interface ships in English, Spanish, German, French, Italian and Portuguese (Brazil), and Quick Add reads natural-language phrases in all six. A phrase with no date simply becomes a task with no due date. Create a backup before importing a large CSV or testing a new alpha build.

See [How Do You Use CyberGo?](https://github.com/CyberGems/CyberGo/wiki/How-Do-You-Use) for everyday examples and the full guides.

---

## 🛠️ Tech Stack & Architecture

### System Requirements

| Requirement | Minimum |
|---|---|
| **Operating system** | Windows 10 or Windows 11, 64-bit |
| **Architecture** | x64 |
| **Processor** | Dual-core 2 GHz or equivalent |
| **Memory** | 4 GB |
| **Disk space** | ~150 MB |
| **Runtime** | None (Electron bundles all dependencies) |
| **Privileges** | Standard user |

For building from source: Node.js 20 LTS or newer with npm.

### Install and run

```powershell
git clone https://github.com/CyberGems/CyberGo.git
cd CyberGo
npm install
npm run dev
```

### Available scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run lint` | Type-check the project without emitting files |
| `npm test` | Run the shared, renderer, and Electron tests |
| `npm run build` | Build the production renderer and Electron bundles |
| `npm run build:electron` | Run electron-builder with the default output directory |
| `npm run release:pre` | Run validation and build the Windows NSIS installer and portable executable in a temporary directory |
| `npm run assets` | Regenerate the tray icon and the notification sound |

`npm run release:pre` places both artifacts in a unique temporary directory. The command prints the exact path when it finishes.

### 🏗️ Architecture

```text
CyberGo/
├── electron/
│   ├── main.ts             Electron main process, windows, IPC, reminders
│   ├── preload.ts          Narrow context bridge exposed to the renderer
│   ├── db.ts               Local SQL.js database and settings persistence
│   ├── window-bounds.ts    Multi-monitor window restoration
│   └── taskbar-settings.ts Launches the Windows taskbar settings helper
├── shared/
│   ├── quick.ts             Natural quick-add parsing
│   ├── schedule.ts          Dates, recurrence, and local time conversion
│   ├── csv.ts               CSV import and export
│   ├── ics.ts               ICS import and export
│   ├── auth.ts              Password and PIN secret validation
│   └── types.ts             Shared item, settings, and IPC types
├── src/
│   ├── components/          React UI, settings, reminders, and shared tooltip
│   ├── lib/                 Formatting, filtering, statistics, and sound
│   ├── themes.ts            Theme variables
│   ├── i18n/                One JSON catalog per language (en, es, de, fr, it, pt)
│   └── i18n.ts              Loads the catalogs and exposes the active copy
├── public/                  Icon, tray asset, and sound assets
└── scripts/                 Asset and pre-release build scripts
```

CyberGo uses **Electron**, **React**, **TypeScript**, **Vite**, **SQL.js**, and **electron-builder**. The renderer communicates with the local Electron process through the preload bridge.

### 🌍 Help translate

Found a wording issue or a better translation? Open a pull request against one language catalog in this repository. Change only the translated value, keep one language per pull request, and run the localization check before submitting. See the [translation guide](https://cybergems.org/translations/) or the [catalog path and check command](https://github.com/CyberGems/CyberGo/wiki/Languages-and-Localization).

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+K` | Open the command palette |
| `Ctrl+F` | Focus the search field while the Settings panel is open |
| `Alt+G` | Quick capture from anywhere in Windows |
| `Enter` | Open or confirm the focused action |
| `Escape` | Close the current modal or cancel the current action |
| `Space` | Select the focused row in the item table |
| `Shift+F10` / `Menu` | Open the context menu for the focused item, calendar item, or field |
| `←` / `→` on a column handle | Resize the focused table column |
| Double-click on a column handle | Restore that column's default width |

Inside the reminder window:

| Shortcut | Action |
|---|---|
| `↑` / `↓` | Move the selection |
| `Enter` | Open the selected reminder |
| `Delete` / `Backspace` | Dismiss the selected reminder |
| `Ctrl+A` | Select every reminder |
| `Shift+F10` / `Menu` | Open the context menu for the focused reminder |
| `Ctrl+click` | Add or remove an item from the selection |

---

## ⭐ Give CyberGo a Star

Enjoying **CyberGo**? Leave a ⭐ on GitHub to support development and help others find it.

<p align="center">
  <a href="https://github.com/CyberGems/CyberGo">
    <img src="https://cybergems.org/media/star/cybergo-star-en.gif" alt="Give CyberGo a Star on GitHub" width="680" />
  </a>
</p>

---

## ❤️ Donate

**CyberGo** is 100% free and open source. If it helps you, please consider [donating](https://cybergems.org/donate) or [starring the repo on GitHub](https://github.com/CyberGems/CyberGo) to support continued development. [Read the full story](https://cybergems.org/about/) behind the project. Thank you! 🙏

<p align="center">
  <a href="https://github.com/sponsors/CyberGems"><img src="https://img.shields.io/badge/Sponsor-GitHub-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="Sponsor CyberGems on GitHub" /></a>
</p>

<p align="center">
  <a href="https://www.paypal.com/donate/?hosted_button_id=M4PY3UPJA5Y6Q"><img src="https://img.shields.io/badge/Donate-PayPal-0070BA?style=for-the-badge&logo=paypal" alt="Donate via PayPal" /></a>
</p>

<p align="center">
  <a href="https://ko-fi.com/cybergems"><img src="https://img.shields.io/badge/Support_me_on_Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white" alt="Support me on Ko-fi" /></a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/cybergems"><img src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black" alt="Buy Me a Coffee" /></a>
</p>

<div align="center">

<details>
<summary><b>Crypto donations (BTC, ETH, USDT, LTC, DOGE): click to view addresses</b></summary>

| Asset | Address | QR |
|---|---|---|
| **<img src="assets/donate/btc.svg" width="18" height="18" alt="" />&nbsp;&nbsp;BTC** | <pre><code>bc1q5mxzz05nmvsheqzx7970euswta3fksxzcfzag4</code></pre> | <img src="assets/donate/qr-btc.png" width="90" height="90" alt="BTC QR" /> |
| **<img src="assets/donate/eth.svg" width="18" height="18" alt="" />&nbsp;&nbsp;ETH** | <pre><code>0x79b703Ec0f77493679Fcd280aF3b983E20c580B8</code></pre> | <img src="assets/donate/qr-eth.png" width="90" height="90" alt="ETH QR" /> |
| **<img src="assets/donate/usdt.svg" width="18" height="18" alt="" />&nbsp;&nbsp;USDT (ERC20 / BEP20)** | <pre><code>0x79b703Ec0f77493679Fcd280aF3b983E20c580B8</code></pre> | <img src="assets/donate/qr-eth.png" width="90" height="90" alt="USDT QR" /> |
| **<img src="assets/donate/usdt.svg" width="18" height="18" alt="" />&nbsp;&nbsp;USDT (TRC20)** | <pre><code>TSVbSk1HSyZ1NprCnAYiw56ECwXgH887mD</code></pre> | <img src="assets/donate/qr-usdt-tron.png" width="90" height="90" alt="USDT TRC20 QR" /> |
| **<img src="assets/donate/ltc.svg" width="18" height="18" alt="" />&nbsp;&nbsp;LTC** | <pre><code>LWGnEHgcFCE2BRkzLnsdPDD8Y8ZeDK577X</code></pre> | <img src="assets/donate/qr-ltc.png" width="90" height="90" alt="LTC QR" /> |
| **<img src="assets/donate/doge.svg" width="18" height="18" alt="" />&nbsp;&nbsp;DOGE** | <pre><code>DRJ8XKP6PiSZ2amMWDeBawkfD2Sy2WTBsy</code></pre> | <img src="assets/donate/qr-doge.png" width="90" height="90" alt="DOGE QR" /> |

> ⚠️ Send only the selected asset on the indicated network. Using the wrong network will result in permanent loss of funds.

</details>

</div>

---

## 📄 License

CyberGo is distributed under the GNU General Public License v3.0 only (SPDX: GPL-3.0-only). See [LICENSE](LICENSE) for the full license text.

This project uses AI coding assistants. See [AI disclosure](AI-DISCLOSURE.md).

Copyright (C) 2026 CyberGems

---

## ❓ FAQ

For frequently asked questions, troubleshooting guides, and detailed configuration instructions, visit the [FAQ](https://github.com/CyberGems/CyberGo/wiki/FAQ) or the [online documentation](https://github.com/CyberGems/CyberGo/wiki).

> Documentation source of truth: the [GitHub Wiki](https://github.com/CyberGems/CyberGo/wiki) is canonical (edited via the `CyberGo.wiki` checkout). The website does not publish CyberGo yet.

---

<div align="center" style="background:#0D0F17; border:1px solid rgba(0,255,255,0.12); border-radius:12px; padding:28px 20px; margin-top:32px;">

### Thanks for using CyberGo! 🎉

Made by [**CyberGems**](https://cybergems.org)

</div>
<p align="center">
  <a href="https://www.reddit.com/submit?url=https%3A%2F%2Fgithub.com%2FCyberGems%2FCyberGo&title=CyberGo%3A%20free%20%26%20open-source%20desktop%20tool%20for%20Windows"><img src="https://img.shields.io/badge/Share_on_Reddit-FF4500?style=for-the-badge&logo=reddit&logoColor=white" alt="Share on Reddit" /></a>
  &nbsp;<a href="https://twitter.com/intent/tweet?text=CyberGo%3A%20free%20%26%20open-source%20desktop%20tool%20for%20Windows&url=https%3A%2F%2Fgithub.com%2FCyberGems%2FCyberGo"><img src="https://img.shields.io/badge/Share_on_X-1DA1F2?style=for-the-badge&logo=x&logoColor=white" alt="Share on X" /></a>
  &nbsp;<a href="https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fgithub.com%2FCyberGems%2FCyberGo"><img src="https://img.shields.io/badge/Share_on_Facebook-1877F2?style=for-the-badge&logo=facebook&logoColor=white" alt="Share on Facebook" /></a>
  &nbsp;<a href="mailto:?subject=CyberGo%3A%20free%20%26%20open-source%20desktop%20tool%20for%20Windows&body=CyberGo%3A%20free%20%26%20open-source%20desktop%20tool%20for%20Windows%20https%3A%2F%2Fgithub.com%2FCyberGems%2FCyberGo"><img src="https://img.shields.io/badge/Share_by_Email-EA4335?style=for-the-badge&logo=gmail&logoColor=white" alt="Share by Email" /></a>
  &nbsp;<a href="https://t.me/share/url?url=https%3A%2F%2Fgithub.com%2FCyberGems%2FCyberGo&text=CyberGo%3A%20free%20%26%20open-source%20desktop%20tool%20for%20Windows"><img src="https://img.shields.io/badge/Share_on_Telegram-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" alt="Share on Telegram" /></a>
  &nbsp;<a href="https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fgithub.com%2FCyberGems%2FCyberGo"><img src="https://img.shields.io/badge/Share_on_LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="Share on LinkedIn" /></a>
</p>

---

## 🔗 See also

More free, open-source, privacy-first apps from [**CyberGems**](https://github.com/CyberGems):

| App | Description |
|:---:|---|
| 🕐&nbsp;[**CyberClock**](https://github.com/CyberGems/CyberClock#readme) | Clock, calendar, timer, stopwatch, relaxation, and compact floating time tools for Windows. |
| 📢&nbsp;[**CyberFeeds**](https://github.com/CyberGems/CyberFeeds#readme) | Follow websites, YouTube and Reddit in one calm, private reading space. |
| 🚀&nbsp;[**CyberLauncher**](https://github.com/CyberGems/CyberLauncher#readme) | Find apps and files, launch favorites and get back to work in seconds. |
| 💻&nbsp;[**CyberManager**](https://github.com/CyberGems/CyberManager#readme) | See what is slowing your PC down and take action without losing your place. |
| 📝&nbsp;[**CyberNotes**](https://github.com/CyberGems/CyberNotes#readme) | Catch ideas, organize your thoughts and keep useful notes close, all on your PC. |
| ⚡&nbsp;[**CyberPaste**](https://github.com/CyberGems/CyberPaste#readme) | Recall anything you have ever copied — text, code, images, files — 100% local. |
| 📸&nbsp;[**CyberSnap**](https://github.com/CyberGems/CyberSnap#readme) | Capture, annotate and share anything — screenshots, recordings, text and color — with speed. |
| ⭐&nbsp;[**CyberTray**](https://github.com/CyberGems/CyberTray#readme) | Your favorite apps, files and links, one gesture away without a crowded taskbar. |
| 💫&nbsp;[**CyberViewer**](https://github.com/CyberGems/CyberViewer#readme) | Open images and videos quickly, explore whole folders and make the edits you need. |
| 🛡️&nbsp;[**CyberWall**](https://github.com/CyberGems/CyberWall#readme) | Choose which apps can connect. Review new connections and keep the rules that work for you. |

➡️ **[Browse all apps at cybergems.org](https://cybergems.org)**

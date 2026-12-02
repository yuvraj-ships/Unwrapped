<div align="center">

# unwrapped

**Your year in every app, privately.**

Wrapped, but for WhatsApp, Spotify, YouTube, Instagram and Netflix — and for all of time.
Built from the data those apps already keep on you. Nothing ever leaves your device.

[**▶ Play the sample story**](https://yuvraj-ships.github.io/Unwrapped/) · [How it works](#how-it-works) · [Add an app](CONTRIBUTING.md)

[![CI](https://github.com/yuvraj-ships/Unwrapped/actions/workflows/ci.yml/badge.svg)](https://github.com/yuvraj-ships/Unwrapped/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-ff6a3d.svg)](LICENSE)

</div>

---

Every big app has to give you a copy of your data if you ask. You get a ZIP full of JSON nobody can read.
**Unwrapped turns it into a story**: full-screen slides you tap through, charts you can explore,
and a card worth posting.

## What you get

| App | Highlights |
| --- | --- |
| 🎧 **Spotify** | Real hours listened (all-time with extended history), top artists & songs, listening clock, skip rate, your "on repeat" day, the first song in your data |
| ▶️ **YouTube** | Videos watched, top channels, Shorts count, most-rewatched video, biggest binge day, top searches |
| 💬 **WhatsApp** | Messages, who texts the most, **who texts first**, **fastest replier**, longest daily streak, top emoji & words, busiest day |
| 📸 **Instagram** | DMs and your DM bestie, followers, **who doesn't follow you back**, likes given, **how many advertisers have your data**, what Instagram thinks you like |
| 🍿 **Netflix** | Hours watched, top shows, **binge record**, devices, profiles |

Plus, for every app:

- **Story mode** — tap through like Instagram stories (hold to pause, ← → on desktop).
- **Any year or all time** — flip between 2026, 2025… or everything.
- **Share cards** — a 1080×1920 image of your year, drawn on your device.
- **Detail pages** — monthly timelines, day × hour heatmaps, a 24-hour activity clock, ranked lists.
- **Sample data** for every app, so anyone can try it in one click.

## Private by design

These exports contain your private messages, so Unwrapped is built to never see them:

- Everything is read and counted **in your browser**. There is no server, no account, no analytics.
- The production site ships a **Content-Security-Policy** with `connect-src 'self'`: the page cannot send data anywhere.
- Big Google exports are **streamed**: only the few files that matter are unpacked, photos and videos are skipped.
- Nothing is stored. Close the tab and it's gone. Load the page, turn off Wi-Fi — it still works.

## How it works

```
your export (.zip / folder / file)
   │  streamed unzip (fflate) — keep only files some app wants
   ▼
detect app by file names → parse (JSON / CSV / TXT / HTML)
   ▼
normalised events with timestamps → summarise for a period
   ▼
slides (story) · sections (charts) · share card (canvas)
```

Each app is one self-contained module in [`src/sources/`](src/sources) that tells the app which files it needs,
how to parse them and what to show. Adding a new app doesn't touch the UI — see [CONTRIBUTING.md](CONTRIBUTING.md).

## Run it locally

```bash
git clone https://github.com/yuvraj-ships/Unwrapped.git
cd Unwrapped
npm install
npm run dev      # http://localhost:5173
npm test         # parser + ZIP tests
npm run build    # static site in dist/
```

## Roadmap

- [ ] More apps: Snapchat, Telegram, Apple Music, Google Maps timeline, LinkedIn, Amazon orders
- [ ] Compare two years side by side
- [ ] "Friends mode" for group chats: everyone's personal card
- [ ] Installable offline app (PWA)
- [ ] More languages for chat exports

## Credits

Made by [Ships Free](https://github.com/yuvraj-ships) — free tools that never upload your data.
Also see [OpenStatement](https://github.com/yuvraj-ships/Openstatement).

Not affiliated with WhatsApp, Spotify, YouTube, Instagram or Netflix. App names are used only to describe which export a file comes from.
MIT licensed.

# unwrapped

Your year in every app.

Spotify makes you a Wrapped once a year. Every other app keeps the same kind of record on you and never shows it.
Unwrapped reads the data export from WhatsApp, Spotify, YouTube, Instagram and Netflix and turns it into a short story,
a page of charts and a card you can post. It runs entirely in your browser, so nothing gets uploaded.

**[Try it with sample data](https://yuvraj-ships.github.io/Unwrapped/)**

[![CI](https://github.com/yuvraj-ships/Unwrapped/actions/workflows/ci.yml/badge.svg)](https://github.com/yuvraj-ships/Unwrapped/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-ff6a3d.svg)](LICENSE)

## What it shows

| App | Some of what you get |
| --- | --- |
| Spotify | Hours listened (every year, with the extended history), top artists and songs, when you listen, skip rate, the day you had one song on repeat |
| YouTube | Videos watched, top channels, how many Shorts, your most rewatched video, your biggest day |
| WhatsApp | Messages, who sends the most, who texts first, who replies fastest, your longest streak, top emoji and words |
| Instagram | Who you message most, followers, who doesn't follow you back, likes, how many advertisers have your name, what Instagram thinks you're into |
| Netflix | Hours watched, top shows, your binge record, devices and profiles |

For every app you can switch between years or look at everything, play it as a story (tap through, hold to pause,
arrow keys on a computer), and save a 1080 × 1920 card made on your device.

## Privacy

Your export has your private messages in it, so the app is built so that it never sees them.

- All the reading and counting happens in your browser. There's no server, no account and no tracking.
- The live site sets a Content-Security-Policy with `connect-src 'self'`, which stops the page from sending data anywhere.
- Large Google exports are streamed, so only the few files that matter get unpacked. Photos and videos are skipped.
- Nothing is saved. Close the tab and it's gone. You can load the page, switch off Wi-Fi and it still works.

## How it works

1. Your ZIP, folder or file is read in the browser. ZIPs are streamed with [fflate](https://github.com/101arrowz/fflate) and only the files an app needs are kept.
2. Each app is one module in [`src/sources/`](src/sources). It says which files it wants, how to parse them, and what to show.
3. The parsed events are summarised for the year you pick, then drawn as story slides, charts and a share card.

Adding an app doesn't touch the interface. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Run it yourself

```bash
git clone https://github.com/yuvraj-ships/Unwrapped.git
cd Unwrapped
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # static site in dist/
```

## Next

- More apps: Snapchat, Telegram, Apple Music, Google Maps timeline, LinkedIn
- Two years side by side
- A card for each person in a group chat
- Install it as an app and use it offline

## About

Made by [Ships Free](https://github.com/yuvraj-ships), who also made [OpenStatement](https://github.com/yuvraj-ships/Openstatement).
Not affiliated with WhatsApp, Spotify, YouTube, Instagram or Netflix. Their names are only used to say which export a file comes from.

MIT licence.

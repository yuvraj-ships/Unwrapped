import type { InputFile, Period, Slide, Source, Summary } from '../types.js';
import {
  basename,
  chronotype,
  countBy,
  dayKey,
  emojis,
  fmt,
  heatmap,
  hourClock,
  hourName,
  inPeriod,
  longestStreak,
  median,
  monthlySeries,
  niceDay,
  pct,
  periodLabel,
  shortWait,
  top,
  words,
  yearsOf,
} from '../lib/util.js';

export interface WaMessage {
  t: number;
  from: string;
  text: string;
  media: boolean;
  deleted: boolean;
}
export interface WaChat {
  name: string;
  messages: WaMessage[];
}
export interface WhatsAppData {
  chats: WaChat[];
}

// [31/12/23, 10:15:32 PM] Name: text        (iPhone)
// 31/12/2023, 22:15 - Name: text            (Android)
const LINE =
  /^\[?(\d{1,4})[./-](\d{1,2})[./-](\d{2,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([AaPp]\.?\s?[Mm]\.?)?\]?\s*(?:[-–]\s*)?(.*)$/;
const MEDIA = /^(<Media omitted>|<attached: .*>|(image|video|audio|sticker|GIF|document|Contact card) omitted|.*\.(jpg|jpeg|png|webp|opus|mp4|pdf) \(file attached\))$/i;
const DELETED = /^(This message was deleted|You deleted this message|This message was deleted by admin)\.?$/i;

function clean(line: string): string {
  return line.replace(/[‎‏‪-‮﻿]/g, '').replace(/[  ]/g, ' ');
}

interface RawLine {
  a: number;
  b: number;
  y: number;
  h: number;
  mi: number;
  s: number;
  ampm?: string;
  rest: string;
}

/** Parse one exported chat (_chat.txt or "WhatsApp Chat with X.txt"). */
export function parseChat(text: string, name: string): WaChat {
  const raw: RawLine[] = [];
  const lines = text.split(/\r?\n/);
  for (const original of lines) {
    const line = clean(original);
    const m = LINE.exec(line);
    if (m && (m[8]?.length ?? 0) > 0) {
      let y = Number(m[3]);
      let a = Number(m[1]);
      let b = Number(m[2]);
      if (m[1]!.length === 4) [y, a, b] = [a, Number(m[3]), b]; // YYYY-MM-DD style → store as (day, month) later
      if (y < 100) y += 2000;
      raw.push({ a, b, y, h: Number(m[4]), mi: Number(m[5]), s: Number(m[6] ?? 0), ampm: m[7], rest: m[8]! });
    } else if (raw.length && line.trim()) {
      raw[raw.length - 1]!.rest += `\n${line}`;
    }
  }

  // Day/month order: any first number > 12 means day-first.
  const dayFirst = raw.some((r) => r.a > 12) || !raw.some((r) => r.b > 12);

  const messages: WaMessage[] = [];
  for (const r of raw) {
    const colon = r.rest.indexOf(': ');
    if (colon <= 0) continue; // system message ("Messages are end-to-end encrypted", "X joined"…)
    const from = r.rest.slice(0, colon).trim();
    if (from.length > 60) continue;
    let text = r.rest.slice(colon + 2).trim();
    let h = r.h;
    if (r.ampm) {
      const pm = /p/i.test(r.ampm);
      if (pm && h < 12) h += 12;
      if (!pm && h === 12) h = 0;
    }
    const day = dayFirst ? r.a : r.b;
    const month = dayFirst ? r.b : r.a;
    const t = new Date(r.y, month - 1, day, h, r.mi, r.s).getTime();
    if (Number.isNaN(t)) continue;
    const media = MEDIA.test(text);
    const deleted = DELETED.test(text);
    if (media || deleted) text = '';
    messages.push({ t, from, text, media, deleted });
  }
  messages.sort((x, y) => x.t - y.t);
  return { name, messages };
}

function chatName(path: string): string {
  const parts = path.split('/');
  for (const p of [...parts].reverse()) {
    const m = /WhatsApp Chat (?:with|-|mit|con|avec|com)\s*(.+?)(\.txt|\.zip)?$/i.exec(p);
    if (m) return m[1]!.trim();
  }
  return basename(path).replace(/\.(txt|zip)$/i, '').replace(/^_chat$/, 'WhatsApp chat');
}

// ------------------------------------------------------------------ summary

const GAP_NEW_CONVERSATION = 4 * 3600_000;
const GAP_REPLY = 12 * 3600_000;

function summarize(data: WhatsAppData, period: Period): Summary {
  const chats = data.chats
    .map((c) => ({ name: c.name, messages: c.messages.filter((m) => inPeriod(m.t, period)) }))
    .filter((c) => c.messages.length);
  const all = chats.flatMap((c) => c.messages);
  const when = periodLabel(period);
  if (!all.length) return emptySummary();

  const people = countBy(all, (m) => m.from);
  const topPeople = top(people, 8, fmt, (k) => `${pct(people.get(k)!, all.length)}% of messages`);
  const emojiCounts = countBy(all.flatMap((m) => emojis(m.text)), (e) => e);
  const wordCounts = countBy(all.flatMap((m) => words(m.text)), (w) => w);
  const hours = hourClock(all.map((m) => m.t));
  const type = chronotype(hours);
  const days = countBy(all, (m) => dayKey(m.t));
  const busiest = [...days].sort((a, b) => b[1] - a[1])[0]!;
  const streak = longestStreak(days.keys());
  const media = all.filter((m) => m.media).length;
  const deleted = all.filter((m) => m.deleted).length;

  // Conversation starters and reply speed, per chat.
  const starters = new Map<string, number>();
  const replies = new Map<string, number[]>();
  for (const c of chats) {
    c.messages.forEach((m, i) => {
      const prev = c.messages[i - 1];
      if (!prev || m.t - prev.t > GAP_NEW_CONVERSATION) starters.set(m.from, (starters.get(m.from) ?? 0) + 1);
      else if (prev.from !== m.from && m.t - prev.t < GAP_REPLY) {
        const list = replies.get(m.from) ?? [];
        list.push(m.t - prev.t);
        replies.set(m.from, list);
      }
    });
  }
  const starterTop = top(starters, 5, (v) => `${fmt(v)} times`);
  const replySpeed = [...replies]
    .filter(([, l]) => l.length >= 5)
    .map(([name, l]) => ({ name, ms: median(l) }))
    .sort((a, b) => a.ms - b.ms);
  const chatTop = top(countBy(chats, (c) => c.name, (c) => c.messages.length), 8);

  const slides: Slide[] = [
    { kind: 'big', kicker: `WhatsApp, ${when}`, value: fmt(all.length), unit: 'messages', caption: chats.length > 1 ? `across ${chats.length} chats.` : `in “${chats[0]!.name}”.` },
  ];
  if (topPeople.length > 1) {
    slides.push({ kind: 'list', kicker: 'The talkers', title: `${topPeople[0]!.label} sent the most`, items: topPeople.slice(0, 5) });
  }
  if (starterTop[0]) {
    slides.push({ kind: 'big', kicker: 'Who texts first?', value: starterTop[0].label, caption: `started the conversation ${starterTop[0].display}.` });
  }
  if (replySpeed[0]) {
    slides.push({ kind: 'big', kicker: 'Fastest replier', value: replySpeed[0].name, caption: `usually replies in ${shortWait(replySpeed[0].ms)}.` });
  }
  slides.push({ kind: 'clock', kicker: 'When you chat', title: type.name, hours, caption: type.caption });
  const emo = top(emojiCounts, 5);
  if (emo.length) slides.push({ kind: 'list', kicker: 'Said it with emoji', title: `${emo[0]!.label} was the favourite`, items: emo });
  if (streak.length > 2) {
    slides.push({ kind: 'big', kicker: 'Longest streak', value: String(streak.length), unit: 'days', caption: `of chatting every single day, starting ${niceDay(streak.start!)}.` });
  }
  slides.push({ kind: 'quote', kicker: 'Busiest day', text: niceDay(busiest[0]), caption: `${fmt(busiest[1])} messages in one day. Something happened.` });

  return {
    empty: false,
    headline: { label: 'messages', value: fmt(all.length) },
    stats: [
      { label: 'Messages', value: fmt(all.length) },
      { label: 'People', value: fmt(people.size) },
      { label: 'Media shared', value: fmt(media) },
      { label: 'Longest streak', value: `${streak.length} days` },
      { label: 'Deleted messages', value: fmt(deleted) },
      { label: 'Peak hour', value: hourName(hours.indexOf(Math.max(...hours))) },
    ],
    slides,
    sections: [
      { kind: 'timeline', title: 'Messages per month', unit: 'messages', points: monthlySeries(all, (m) => m.t) },
      { kind: 'bars', title: 'Who sends the most', items: topPeople },
      ...(chats.length > 1 ? [{ kind: 'bars' as const, title: 'Most active chats', items: chatTop }] : []),
      { kind: 'heatmap', title: 'When the chat is alive', note: 'Day of week × hour', grid: heatmap(all.map((m) => m.t)) },
      { kind: 'bars', title: 'Conversation starters', note: 'First message after 4+ quiet hours', items: starterTop },
      {
        kind: 'bars',
        title: 'Typical reply time',
        note: 'Median, lower is faster',
        items: replySpeed.slice(0, 8).map((r) => ({ label: r.name, value: r.ms, display: shortWait(r.ms) })),
      },
      { kind: 'chips', title: 'Top emoji', items: top(emojiCounts, 24).map((e) => `${e.label} ${e.display}`) },
      { kind: 'chips', title: 'Most used words', items: top(wordCounts, 30).map((w) => `${w.label} · ${w.display}`) },
    ],
    share: [
      { label: 'messages', value: fmt(all.length) },
      { label: 'top texter', value: topPeople[0]?.label ?? '—' },
      { label: 'longest streak', value: `${streak.length} days` },
      { label: 'favourite emoji', value: emo[0]?.label ?? '—' },
    ],
  };
}

function emptySummary(): Summary {
  return { empty: true, headline: { label: 'messages', value: '0' }, stats: [], slides: [], sections: [], share: [] };
}

export const whatsapp: Source<WhatsAppData> = {
  id: 'whatsapp',
  name: 'WhatsApp',
  verb: 'Chatting',
  wants: (p) => /\.txt$/i.test(p) && (/whatsapp/i.test(p) || /(^|\/)_chat\.txt$/i.test(p)),
  async parse(files: InputFile[]) {
    const chats: WaChat[] = [];
    for (const f of files) {
      const chat = parseChat(await f.text(), chatName(f.path));
      if (chat.messages.length) chats.push(chat);
    }
    return chats.length ? { chats } : null;
  },
  years: (d) => yearsOf(d.chats.flatMap((c) => c.messages.map((m) => m.t))),
  summarize,
  guide: {
    wait: 'Instant',
    steps: [
      'Open the chat (or group) in WhatsApp.',
      'Tap the name at the top → scroll down → Export chat.',
      'Choose “Without media” — it is faster and all you need.',
      'Save or send the file to your computer. Repeat for more chats.',
    ],
    drop: 'The .zip or .txt file(s) — you can drop several chats at once.',
    tip: 'Everyone in an exported chat appears in the stats. Only share screenshots your friends are happy with.',
  },
};

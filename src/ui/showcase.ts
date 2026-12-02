/**
 * Landing-page visuals, all drawn in code (no stock images):
 * a phone playing a looping mini story, floating insight stickers,
 * an insight ticker and a bento grid of live charts.
 */
import type { SourceId } from '../types.js';
import { clockSvg, rankedBars } from './charts.js';
import { h, reducedMotion, svg } from './dom.js';
import { glyph, themeVars } from './themes.js';

interface Mini {
  id: SourceId;
  kicker: string;
  value?: string;
  unit?: string;
  caption: string;
  hours?: number[];
}

const NIGHT = [7, 5, 3, 1, 0, 0, 0, 1, 2, 3, 3, 4, 5, 4, 4, 4, 5, 6, 8, 10, 12, 13, 12, 10];

const MINIS: Mini[] = [
  { id: 'spotify', kicker: 'Spotify · 2026', value: '1,284', unit: 'hours', caption: 'About 53 days, back to back.' },
  { id: 'whatsapp', kicker: 'Who texts first?', value: 'Meera', caption: 'started the chat 231 times.' },
  { id: 'youtube', kicker: 'Your watching clock', caption: '41% of it after 10 PM.', hours: NIGHT },
  { id: 'instagram', kicker: 'Who has your data', value: '214', unit: 'advertisers', caption: 'have a list with your name on it.' },
  { id: 'netflix', kicker: 'Binge record', value: '9', unit: 'episodes', caption: 'of one show in a single day.' },
];

function miniSlide(m: Mini): HTMLElement {
  return h(
    'div',
    { className: 'mini', style: themeVars(m.id) },
    h('span', { className: 'mini-glyph' }, svg(glyph(m.id, 26))),
    h('p', { className: 'mini-kicker' }, m.kicker),
    m.hours ? h('div', { className: 'mini-clock' }, clockSvg(m.hours, 200, false)) : null,
    m.value ? h('p', { className: `mini-value${m.value.length > 5 ? ' long' : ''}` }, m.value) : null,
    m.unit ? h('p', { className: 'mini-unit' }, m.unit) : null,
    h('p', { className: 'mini-caption' }, m.caption),
  );
}

/** A phone that plays a short looping story. */
export function heroPhone(): HTMLElement {
  const bars = MINIS.map(() => h('span', { className: 'pb' }, h('span')));
  const screen = h('div', { className: 'phone-screen' });
  const phone = h(
    'div',
    { className: 'phone', 'aria-hidden': 'true' },
    h('span', { className: 'phone-island' }),
    h('div', { className: 'phone-bars' }, bars),
    screen,
  );
  let i = -1;
  const step = () => {
    if (!phone.isConnected && i >= 0) return;
    i = (i + 1) % MINIS.length;
    const m = MINIS[i]!;
    phone.setAttribute('style', themeVars(m.id));
    screen.replaceChildren(miniSlide(m));
    bars.forEach((b, j) => {
      b.classList.toggle('done', j < i);
      b.classList.toggle('now', j === i);
    });
    // restart the bar animation
    const fill = bars[i]!.firstElementChild as HTMLElement;
    fill.style.animation = 'none';
    void fill.offsetWidth;
    fill.style.animation = '';
    if (!reducedMotion()) setTimeout(step, 2800);
  };
  step();
  return phone;
}

const STICKERS: { text: string; id: SourceId; pos: string; depth: number; rot: number }[] = [
  { text: '22-day streak', id: 'whatsapp', pos: 'top:6%;left:-6%', depth: 26, rot: -6 },
  { text: 'Neon Monsoon, 98 h', id: 'spotify', pos: 'top:28%;right:-12%', depth: -22, rot: 5 },
  { text: '37 don’t follow back', id: 'instagram', pos: 'bottom:24%;left:-14%', depth: 34, rot: 4 },
  { text: 'Night owl', id: 'youtube', pos: 'bottom:6%;right:-4%', depth: -30, rot: -5 },
  { text: 'Replies in 41 sec', id: 'netflix', pos: 'top:52%;right:-18%', depth: 18, rot: -3 },
];

export function heroStage(): HTMLElement {
  return h(
    'div',
    { className: 'stage' },
    h('div', { className: 'stage-glow', 'aria-hidden': 'true' }),
    h('div', { className: 'stage-ring', 'aria-hidden': 'true', 'data-depth': '-10' }),
    h('div', { className: 'phone-wrap', 'data-depth': '8' }, heroPhone()),
    STICKERS.map((s, i) =>
      h('span', { className: 'sticker', style: `${s.pos};${themeVars(s.id)}--rot:${s.rot}deg;--d:${0.4 + i * 0.15}s`, 'data-depth': String(s.depth), 'aria-hidden': 'true' }, s.text),
    ),
  );
}

const TICKER = [
  'who texts first',
  'your real hours on Spotify',
  'the 3 AM YouTube habit',
  'how many advertisers have your name',
  'your biggest Netflix binge',
  'the fastest replier in the group',
  'who doesn’t follow you back',
  'the song you couldn’t stop playing',
  'your most used emoji',
  'your longest streak',
];

export function ticker(): HTMLElement {
  const items = [...TICKER, ...TICKER].map((t, i) => h('span', i >= TICKER.length ? { 'aria-hidden': 'true' } : {}, t));
  return h('div', { className: 'ticker', role: 'marquee', 'aria-label': 'Things Unwrapped shows you' }, h('div', { className: 'ticker-track' }, items));
}

/** Bento grid of real chart components, with made-up example data. */
export function bento(): HTMLElement {
  const heat = Array.from({ length: 7 }, (_, d) =>
    Array.from({ length: 24 }, (_, hr) => {
      const night = NIGHT[hr]! * (d >= 4 ? 1.4 : 1);
      return Math.max(0, night + Math.sin(d * 3 + hr) * 2);
    }),
  );
  const max = Math.max(...heat.flat());
  const heatEl = h(
    'div',
    { className: 'mini-heat' },
    heat.flatMap((row) => row.map((v) => h('span', { style: `--o:${(0.08 + 0.92 * (v / max) ** 1.2).toFixed(2)}` }))),
  );
  const bubbles = h(
    'div',
    { className: 'bubbles' },
    h('p', { className: 'b them', style: '--d:0.1s' }, 'you up?'),
    h('p', { className: 'b me', style: '--d:0.5s' }, 'always'),
    h('p', { className: 'b them', style: '--d:0.9s' }, 'apparently you texted first 231 times'),
  );
  const card = h(
    'div',
    { className: 'card-mock', style: themeVars('spotify') },
    h('p', { className: 'cm-k' }, 'unwrapped · 2026'),
    h('p', { className: 'cm-t' }, 'My 2026 on Spotify'),
    h('p', { className: 'cm-v' }, '1,284'),
    h('p', { className: 'cm-l' }, 'hours listened'),
    h('p', { className: 'cm-k' }, 'top artist'),
    h('p', { className: 'cm-a' }, 'Neon Monsoon'),
  );

  const tile = (cls: string, theme: SourceId, eyebrow: string, title: string, body: Node, note?: string) =>
    h('article', { className: `bento-tile reveal ${cls}`, style: themeVars(theme) }, h('p', { className: 'eyebrow' }, eyebrow), h('h3', {}, title), body, note ? h('p', { className: 'bento-note' }, note) : null);

  return h(
    'div',
    { className: 'bento' },
    tile('b-clock', 'youtube', 'Watching', 'Your day, as a clock', h('div', { className: 'bento-clock' }, clockSvg(NIGHT, 300)), 'When you’re most on your phone. Mine peaks at 9 PM.'),
    tile(
      'b-top',
      'spotify',
      'Listening',
      'Your real top artists',
      rankedBars(
        [
          { label: 'Neon Monsoon', value: 98, display: '98 h' },
          { label: 'The Paper Boats', value: 54, display: '54 h' },
          { label: 'Kavya & The Kites', value: 41, display: '41 h' },
          { label: 'Lo-Fi Ledger', value: 30, display: '30 h' },
          { label: 'Aria Noor', value: 22, display: '22 h' },
        ],
        { compact: true },
      ),
    ),
    tile('b-chat', 'whatsapp', 'Chatting', 'Who texts first?', bubbles),
    tile('b-card', 'spotify', 'Share', 'A card to post', card, '1080 × 1920, made on your phone.'),
    tile('b-heat', 'netflix', 'Bingeing', 'Your week', heatEl, 'One square per hour. Darker means busier.'),
    tile(
      'b-ads',
      'instagram',
      'Scrolling',
      'Who has your name',
      h('div', { className: 'ads' }, h('span', { className: 'ads-n' }, '214'), h('span', {}, 'advertisers uploaded a list with your name on it')),
    ),
  );
}

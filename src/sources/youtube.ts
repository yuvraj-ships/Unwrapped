import type { InputFile, Period, Slide, Source, Summary } from '../types.js';
import {
  chronotype,
  countBy,
  dayKey,
  fmt,
  heatmap,
  hourClock,
  inPeriod,
  monthlySeries,
  niceDate,
  niceDay,
  pct,
  periodLabel,
  top,
  weekday,
  WEEKDAYS,
  yearsOf,
} from '../lib/util.js';

export interface Watch {
  t: number;
  title: string;
  url?: string;
  channel?: string;
  music: boolean;
  short: boolean;
  ad: boolean;
}
export interface Search {
  t: number;
  query: string;
}
export interface YouTubeData {
  watches: Watch[];
  searches: Search[];
}

interface Item {
  header?: string;
  title?: string;
  titleUrl?: string;
  subtitles?: { name?: string; url?: string }[];
  time?: string;
  details?: { name?: string }[];
}

const WATCHED = /^(Watched|Visto|Has visto|Regardé|Angesehen|Assistiu|देखा)\s+/i;
const SEARCHED = /^(Searched for|Buscaste|Has buscado|Recherche|Gesucht nach|Pesquisou)\s+/i;

function watchFrom(item: Item): Watch | null {
  const t = item.time ? Date.parse(item.time) : NaN;
  if (Number.isNaN(t) || !item.title) return null;
  const url = item.titleUrl;
  const title = item.title.replace(WATCHED, '').replace(/\s+watched$/i, '').trim();
  return {
    t,
    title: url ? title : 'A video that has been removed',
    ...(url ? { url } : {}),
    ...(item.subtitles?.[0]?.name ? { channel: item.subtitles[0].name } : {}),
    music: /music/i.test(item.header ?? ''),
    short: !!url && /\/shorts\//.test(url),
    ad: !!item.details?.some((d) => /ads/i.test(d.name ?? '')),
  };
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&nbsp;| /g, ' ');
}

/** Takeout's default is HTML. Best effort: one entry per content cell. */
export function parseHistoryHtml(html: string): Item[] {
  const items: Item[] = [];
  const cells = html.split(/<div class="content-cell[^"]*mdl-typography--body-1">/).slice(1);
  for (const cell of cells) {
    const body = cell.split('</div>')[0] ?? '';
    const links = [...body.matchAll(/<a href="([^"]+)">([\s\S]*?)<\/a>/g)];
    const parts = body.split('<br>').map((p) => decodeEntities(p.replace(/<[^>]+>/g, '')).trim()).filter(Boolean);
    const dateText = parts[parts.length - 1] ?? '';
    // "Nov 30, 2026, 10:15:32 PM IST" → drop the timezone name, Date.parse handles the rest.
    const t = Date.parse(dateText.replace(/\s+[A-Z]{2,5}$/, '').replace(/,(\s+\d{1,2}:)/, '$1'));
    if (Number.isNaN(t)) continue;
    const first = parts[0] ?? '';
    const title = links[0] ? decodeEntities(links[0][2]!) : first;
    items.push({
      title: `Watched ${title}`,
      ...(links[0] ? { titleUrl: links[0][1] } : {}),
      ...(links[1] ? { subtitles: [{ name: decodeEntities(links[1][2]!) }] } : {}),
      time: new Date(t).toISOString(),
      header: /music\.youtube/.test(body) ? 'YouTube Music' : 'YouTube',
      ...(/From Google Ads/i.test(cell) ? { details: [{ name: 'From Google Ads' }] } : {}),
    });
  }
  return items;
}

function summarize(data: YouTubeData, period: Period): Summary {
  const all = data.watches.filter((w) => inPeriod(w.t, period));
  const ads = all.filter((w) => w.ad).length;
  const watches = all.filter((w) => !w.ad);
  const when = periodLabel(period);
  if (!watches.length) return { empty: true, headline: { label: 'videos', value: '0' }, stats: [], slides: [], sections: [], share: [] };

  const videos = watches.filter((w) => !w.music);
  const songs = watches.filter((w) => w.music);
  const shorts = videos.filter((w) => w.short).length;
  const channels = countBy(videos, (w) => w.channel);
  const topChannels = top(channels, 10, (v) => `${fmt(v)} videos`);
  const rewatch = countBy(videos.filter((w) => w.url), (w) => w.title);
  const topRewatch = top(rewatch, 8, (v) => `${fmt(v)}×`).filter((r) => r.value > 1);
  const hours = hourClock(watches.map((w) => w.t));
  const type = chronotype(hours);
  const days = countBy(watches, (w) => dayKey(w.t));
  const bigDay = [...days].sort((a, b) => b[1] - a[1])[0]!;
  const weekdays = countBy(watches, (w) => WEEKDAYS[weekday(w.t)]);
  const favDay = [...weekdays].sort((a, b) => b[1] - a[1])[0]!;
  const first = watches[0]; // already sorted oldest first
  const searches = data.searches.filter((s) => inPeriod(s.t, period));
  const topSearches = top(countBy(searches, (s) => s.query.toLowerCase()), 12);
  const perDay = watches.length / Math.max(1, days.size);

  const slides: Slide[] = [
    { kind: 'big', kicker: `YouTube, ${when}`, value: fmt(watches.length), unit: 'videos', caption: `About ${perDay.toFixed(0)} a day on the days you watched.` },
  ];
  if (topChannels[0]) slides.push({ kind: 'big', kicker: 'Your channel', value: topChannels[0].label, caption: `${topChannels[0].display}. Basically a subscriber-in-chief.` });
  if (topChannels.length > 2) slides.push({ kind: 'list', kicker: 'Top channels', title: 'Where your evenings went', items: topChannels.slice(0, 5) });
  if (shorts > 20) slides.push({ kind: 'big', kicker: 'Shorts', value: fmt(shorts), unit: 'shorts', caption: `${pct(shorts, videos.length)}% of everything you watched was vertical.` });
  slides.push({ kind: 'clock', kicker: 'Your watching clock', title: type.name, hours, caption: type.caption });
  if (topRewatch[0]) slides.push({ kind: 'quote', kicker: 'Couldn’t stop rewatching', text: topRewatch[0].label, caption: `Watched ${topRewatch[0].display}.` });
  slides.push({ kind: 'big', kicker: 'Biggest binge', value: fmt(bigDay[1]), unit: 'videos', caption: `on ${niceDay(bigDay[0])}. ${favDay[0]}s are your YouTube day.` });
  if (songs.length > 20) slides.push({ kind: 'big', kicker: 'YouTube Music', value: fmt(songs.length), unit: 'songs', caption: 'played through YouTube Music.' });
  if (ads > 0) slides.push({ kind: 'big', kicker: 'Ads you clicked', value: fmt(ads), caption: 'Google counts these in your history too.' });
  if (period === 'all' && first) slides.push({ kind: 'quote', kicker: 'The first video in your history', text: first.title, caption: `${first.channel ? `by ${first.channel}, ` : ''}${niceDate(first.t)}.` });

  return {
    empty: false,
    headline: { label: 'videos watched', value: fmt(watches.length) },
    stats: [
      { label: 'Videos', value: fmt(videos.length) },
      { label: 'Channels', value: fmt(channels.size) },
      { label: 'Shorts', value: fmt(shorts) },
      ...(songs.length ? [{ label: 'YouTube Music', value: `${fmt(songs.length)} songs` }] : []),
      { label: 'Favourite day', value: favDay[0] },
      ...(searches.length ? [{ label: 'Searches', value: fmt(searches.length) }] : []),
    ],
    slides,
    sections: [
      { kind: 'timeline', title: 'Videos per month', unit: 'videos', points: monthlySeries(watches, (w) => w.t) },
      { kind: 'bars', title: 'Top channels', items: topChannels },
      ...(topRewatch.length ? [{ kind: 'bars' as const, title: 'Most rewatched', items: topRewatch }] : []),
      { kind: 'heatmap', title: 'Your watching week', note: 'Day of week × hour', grid: heatmap(watches.map((w) => w.t)) },
      { kind: 'clock', title: 'Watching clock', hours },
      ...(topSearches.length ? [{ kind: 'chips' as const, title: 'What you searched most', items: topSearches.map((s) => `${s.label} · ${s.display}`) }] : []),
    ],
    share: [
      { label: 'videos watched', value: fmt(watches.length) },
      { label: 'top channel', value: topChannels[0]?.label ?? '—' },
      { label: 'shorts', value: fmt(shorts) },
      { label: 'watching style', value: type.name },
    ],
  };
}

export const youtube: Source<YouTubeData> = {
  id: 'youtube',
  name: 'YouTube',
  verb: 'Watching',
  wants: (p) => /(watch-history|search-history)\.(json|html)$/i.test(p),
  async parse(files: InputFile[]) {
    const watches: Watch[] = [];
    const searches: Search[] = [];
    for (const f of files) {
      const text = await f.text();
      let items: Item[] = [];
      if (/\.json$/i.test(f.name)) {
        try {
          const parsed = JSON.parse(text) as unknown;
          if (Array.isArray(parsed)) items = parsed as Item[];
        } catch {
          items = [];
        }
      } else items = parseHistoryHtml(text);
      if (/search-history/i.test(f.name)) {
        for (const it of items) {
          const t = it.time ? Date.parse(it.time) : NaN;
          if (!Number.isNaN(t) && it.title) searches.push({ t, query: it.title.replace(SEARCHED, '').replace(/^Watched\s+/, '').trim() });
        }
      } else {
        for (const it of items) {
          const w = watchFrom(it);
          if (w) watches.push(w);
        }
      }
    }
    if (!watches.length && !searches.length) return null;
    watches.sort((a, b) => a.t - b.t);
    return { watches, searches };
  },
  years: (d) => yearsOf(d.watches.map((w) => w.t)),
  summarize,
  guide: {
    wait: 'Minutes to hours',
    steps: [
      'Go to takeout.google.com and click “Deselect all”.',
      'Scroll to “YouTube and YouTube Music” and tick it.',
      'Click “Multiple formats” → set History to JSON (HTML works too, JSON is better).',
      'Click “All YouTube data included” → keep only “history”. Then Next step → Create export.',
      'Download the ZIP from the email Google sends.',
    ],
    drop: 'The takeout-….zip file (or just watch-history.json).',
    tip: 'Only select YouTube — a full Google export can be many gigabytes.',
  },
};

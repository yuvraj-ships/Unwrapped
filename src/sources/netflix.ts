import type { InputFile, Period, Slide, Source, Summary } from '../types.js';
import {
  chronotype,
  countBy,
  dayKey,
  fmt,
  heatmap,
  hourClock,
  hoursDisplay,
  inPeriod,
  monthlySeries,
  niceDay,
  parseCSV,
  periodLabel,
  top,
  yearsOf,
} from '../lib/util.js';

export interface View {
  t: number;
  /** Minutes watched, when known (ViewingActivity.csv). */
  min?: number;
  title: string;
  show: string;
  episode?: string;
  profile?: string;
  device?: string;
}
export interface NetflixData {
  views: View[];
  /** false when only the simple "Title, Date" history was provided (no watch time). */
  hasDuration: boolean;
}

/** "Stranger Things: Season 4: Chapter One" → show "Stranger Things", episode "Chapter One". */
export function splitTitle(title: string): { show: string; episode?: string } {
  const m = /^(.*?):\s*((?:Season|Series|Part|Volume|Vol\.|Chapter|Book|Limited Series|Collection|Staffel|Temporada|Saison)\b[^:]*)(?::\s*(.*))?$/i.exec(title);
  if (m) return { show: m[1]!.trim(), ...(m[3] ? { episode: m[3].trim() } : {}) };
  // "Show: Episode name" with no season marker
  const parts = title.split(': ');
  if (parts.length >= 2) return { show: parts[0]!.trim(), episode: parts.slice(1).join(': ').trim() };
  return { show: title.trim() };
}

function toMinutes(d: string): number {
  const [h, m, s] = d.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0) + (s ?? 0) / 60;
}

export function parseNetflixCSV(text: string): NetflixData | null {
  const rows = parseCSV(text);
  const head = rows[0]?.map((h) => h.trim().toLowerCase()) ?? [];
  const views: View[] = [];
  const col = (n: string) => head.indexOf(n);

  if (col('start time') >= 0 && col('title') >= 0) {
    const [iProfile, iStart, iDur, iTitle, iSupp, iDevice] = ['profile name', 'start time', 'duration', 'title', 'supplemental video type', 'device type'].map(col);
    for (const r of rows.slice(1)) {
      if (iSupp! >= 0 && r[iSupp!]?.trim()) continue; // trailers, previews, hooks
      const t = Date.parse(`${r[iStart!]!.trim().replace(' ', 'T')}Z`);
      const title = r[iTitle!]?.trim();
      if (Number.isNaN(t) || !title) continue;
      const min = toMinutes(r[iDur!] ?? '0');
      if (min < 1) continue;
      const { show, episode } = splitTitle(title);
      views.push({ t, min, title, show, ...(episode ? { episode } : {}), ...(r[iProfile!] ? { profile: r[iProfile!]!.trim() } : {}), ...(r[iDevice!] ? { device: r[iDevice!]!.trim() } : {}) });
    }
    return views.length ? { views, hasDuration: true } : null;
  }

  if (col('title') >= 0 && col('date') >= 0) {
    // NetflixViewingHistory.csv from the account page: dates like 12/31/23 or 31/12/2023.
    const iT = col('title');
    const iD = col('date');
    const dates = rows.slice(1).map((r) => (r[iD] ?? '').split(/[./-]/).map(Number));
    const dayFirst = dates.some((d) => (d[0] ?? 0) > 12);
    for (const [i, r] of rows.slice(1).entries()) {
      const d = dates[i]!;
      if (d.length < 3) continue;
      let [a, b, y] = d as [number, number, number];
      if (y < 100) y += 2000;
      const t = new Date(y, (dayFirst ? b : a) - 1, dayFirst ? a : b, 20).getTime();
      const title = r[iT]?.trim();
      if (Number.isNaN(t) || !title) continue;
      const { show, episode } = splitTitle(title);
      views.push({ t, title, show, ...(episode ? { episode } : {}) });
    }
    return views.length ? { views, hasDuration: false } : null;
  }
  return null;
}

function summarize(data: NetflixData, period: Period): Summary {
  const views = data.views.filter((v) => inPeriod(v.t, period));
  const when = periodLabel(period);
  if (!views.length) return { empty: true, headline: { label: 'hours', value: '0' }, stats: [], slides: [], sections: [], share: [] };

  const timed = data.hasDuration;
  const totalMin = views.reduce((s, v) => s + (v.min ?? 0), 0);
  const showWeight = countBy(views, (v) => v.show, (v) => (timed ? v.min ?? 0 : 1));
  const topShows = top(showWeight, 10, (v) => (timed ? hoursDisplay(v) : `${fmt(v)} episodes`));
  const episodes = views.filter((v) => v.episode).length;
  const movies = views.length - episodes;
  const hours = hourClock(views.map((v) => v.t), timed ? (i) => views[i]!.min ?? 0 : undefined);
  const type = chronotype(hours);
  const days = countBy(views, (v) => dayKey(v.t), (v) => (timed ? v.min ?? 0 : 1));
  const bigDay = [...days].sort((a, b) => b[1] - a[1])[0]!;
  // Binge record: most episodes of one show in a single day.
  const binge = [...countBy(views.filter((v) => v.episode), (v) => `${dayKey(v.t)}|${v.show}`)].sort((a, b) => b[1] - a[1])[0];
  const devices = countBy(views, (v) => v.device, (v) => v.min ?? 1);
  const profiles = countBy(views, (v) => v.profile, (v) => v.min ?? 1);

  const slides: Slide[] = [
    timed
      ? { kind: 'big', kicker: `Netflix, ${when}`, value: fmt(totalMin / 60), unit: 'hours', caption: `That's ${(totalMin / 60 / 24).toFixed(1)} days, back to back.` }
      : { kind: 'big', kicker: `Netflix, ${when}`, value: fmt(views.length), unit: 'titles', caption: 'episodes and films, start to finish.' },
  ];
  if (topShows[0]) slides.push({ kind: 'big', kicker: 'Your most-watched', value: topShows[0].label, caption: `${topShows[0].display}, more than anything else.` });
  if (topShows.length > 2) slides.push({ kind: 'list', kicker: 'Top shows', title: 'What you actually watched', items: topShows.slice(0, 5) });
  if (binge && binge[1] >= 3) {
    const [day, show] = binge[0].split('|');
    slides.push({ kind: 'big', kicker: 'Binge record', value: String(binge[1]), unit: 'episodes', caption: `of ${show}, all on ${niceDay(day!)}.` });
  }
  slides.push({ kind: 'clock', kicker: 'When you watch', title: type.name, hours, caption: type.caption });
  slides.push({ kind: 'big', kicker: 'Biggest Netflix day', value: timed ? hoursDisplay(bigDay[1]) : `${fmt(bigDay[1])}`, unit: timed ? undefined : 'titles', caption: `on ${niceDay(bigDay[0])}.` });
  if (devices.size > 1) {
    const d = top(devices, 1)[0]!;
    slides.push({ kind: 'big', kicker: 'Favourite screen', value: d.label, caption: 'is where most of your watching happened.' });
  }

  return {
    empty: false,
    headline: timed ? { label: 'hours watched', value: fmt(totalMin / 60) } : { label: 'titles watched', value: fmt(views.length) },
    stats: [
      ...(timed ? [{ label: 'Watch time', value: hoursDisplay(totalMin) }] : []),
      { label: 'Episodes', value: fmt(episodes) },
      { label: 'Films & specials', value: fmt(movies) },
      { label: 'Different shows', value: fmt(showWeight.size) },
      ...(binge ? [{ label: 'Binge record', value: `${binge[1]} episodes` }] : []),
      ...(profiles.size > 1 ? [{ label: 'Profiles', value: fmt(profiles.size) }] : []),
    ],
    slides,
    sections: [
      { kind: 'timeline', title: timed ? 'Hours per month' : 'Titles per month', unit: timed ? 'hours' : 'titles', points: monthlySeries(views, (v) => v.t, (v) => (timed ? (v.min ?? 0) / 60 : 1)) },
      { kind: 'bars', title: 'Top shows & films', items: topShows },
      { kind: 'heatmap', title: 'Your watching week', note: 'Day of week × hour', grid: heatmap(views.map((v) => v.t)) },
      ...(devices.size ? [{ kind: 'bars' as const, title: 'Devices', items: top(devices, 6, (v) => hoursDisplay(v)) }] : []),
      ...(profiles.size > 1 ? [{ kind: 'bars' as const, title: 'Profiles', note: 'Everyone on the account is in the export', items: top(profiles, 6, (v) => hoursDisplay(v)) }] : []),
    ],
    share: [
      timed ? { label: 'hours watched', value: fmt(totalMin / 60) } : { label: 'titles watched', value: fmt(views.length) },
      { label: 'top show', value: topShows[0]?.label ?? '—' },
      ...(binge ? [{ label: 'binge record', value: `${binge[1]} eps in a day` }] : []),
      { label: 'watching style', value: type.name },
    ].slice(0, 4),
  };
}

export const netflix: Source<NetflixData> = {
  id: 'netflix',
  name: 'Netflix',
  verb: 'Bingeing',
  wants: (p) => /(ViewingActivity|NetflixViewingHistory)[^/]*\.csv$/i.test(p),
  async parse(files: InputFile[]) {
    let best: NetflixData | null = null;
    for (const f of files) {
      const d = parseNetflixCSV(await f.text());
      if (d && (!best || (d.hasDuration && !best.hasDuration) || d.views.length > best.views.length)) best = d;
    }
    best?.views.sort((a, b) => a.t - b.t);
    return best;
  },
  years: (d) => yearsOf(d.views.map((v) => v.t)),
  summarize,
  guide: {
    wait: 'Instant (titles only) · ~1 day (full history with watch time)',
    steps: [
      'Quick: netflix.com → Account → Profiles → your profile → Viewing activity → “Download all” at the bottom.',
      'Full (with hours): netflix.com/account/getmyinfo → Submit request → confirm the email.',
      'When the email arrives (usually within a day), download the ZIP.',
    ],
    drop: 'NetflixViewingHistory.csv (quick) or the full netflix-report ZIP.',
    tip: 'The full report includes watch time and devices for every profile on the account.',
  },
};

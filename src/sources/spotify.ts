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
  niceDate,
  niceDay,
  pct,
  periodLabel,
  readJSON,
  top,
  yearsOf,
} from '../lib/util.js';

export interface Play {
  /** When the play ended (ms). */
  t: number;
  ms: number;
  track?: string;
  artist?: string;
  album?: string;
  show?: string;
  episode?: string;
  skipped?: boolean;
  platform?: string;
}
export interface SpotifyData {
  plays: Play[];
  /** Extended history has albums, skips and platforms. */
  extended: boolean;
}

/** A "real" play, as Spotify counts it for streams. */
const COUNTS_AS_PLAY = 30_000;

interface Simple {
  endTime?: string;
  artistName?: string;
  trackName?: string;
  podcastName?: string;
  episodeName?: string;
  msPlayed?: number;
}
interface Extended {
  ts?: string;
  ms_played?: number;
  master_metadata_track_name?: string | null;
  master_metadata_album_artist_name?: string | null;
  master_metadata_album_album_name?: string | null;
  episode_name?: string | null;
  episode_show_name?: string | null;
  skipped?: boolean | null;
  reason_end?: string | null;
  platform?: string | null;
}

function platformName(p?: string | null): string | undefined {
  if (!p) return undefined;
  const s = p.toLowerCase();
  if (/android/.test(s)) return 'Android';
  if (/ios|iphone|ipad/.test(s)) return 'iPhone / iPad';
  if (/windows/.test(s)) return 'Windows';
  if (/os x|osx|mac/.test(s)) return 'Mac';
  if (/web|chrome|browser/.test(s)) return 'Web player';
  if (/cast|tv|sonos|speaker|playstation|xbox/.test(s)) return 'TV & speakers';
  return 'Other';
}

export function parsePlays(rows: unknown[]): { plays: Play[]; extended: boolean } {
  const plays: Play[] = [];
  let extended = false;
  for (const r of rows as (Simple & Extended)[]) {
    if (r.ts) {
      extended = true;
      const t = Date.parse(r.ts);
      if (Number.isNaN(t)) continue;
      plays.push({
        t,
        ms: r.ms_played ?? 0,
        ...(r.master_metadata_track_name ? { track: r.master_metadata_track_name } : {}),
        ...(r.master_metadata_album_artist_name ? { artist: r.master_metadata_album_artist_name } : {}),
        ...(r.master_metadata_album_album_name ? { album: r.master_metadata_album_album_name } : {}),
        ...(r.episode_show_name ? { show: r.episode_show_name } : {}),
        ...(r.episode_name ? { episode: r.episode_name } : {}),
        skipped: r.skipped === true || r.reason_end === 'fwdbtn',
        ...(platformName(r.platform) ? { platform: platformName(r.platform)! } : {}),
      });
    } else if (r.endTime) {
      // "2026-01-02 13:45" in UTC
      const t = Date.parse(`${r.endTime.replace(' ', 'T')}:00Z`);
      if (Number.isNaN(t)) continue;
      plays.push({
        t,
        ms: r.msPlayed ?? 0,
        ...(r.trackName ? { track: r.trackName } : {}),
        ...(r.artistName ? { artist: r.artistName } : {}),
        ...(r.podcastName ? { show: r.podcastName } : {}),
        ...(r.episodeName ? { episode: r.episodeName } : {}),
      });
    }
  }
  return { plays, extended };
}

const minutes = (ms: number) => ms / 60_000;

function summarize(data: SpotifyData, period: Period): Summary {
  const plays = data.plays.filter((p) => inPeriod(p.t, period));
  const when = periodLabel(period);
  if (!plays.length) return { empty: true, headline: { label: 'hours', value: '0' }, stats: [], slides: [], sections: [], share: [] };

  const music = plays.filter((p) => p.track && p.artist);
  const pods = plays.filter((p) => p.show);
  const totalMin = minutes(plays.reduce((s, p) => s + p.ms, 0));
  const artistMin = countBy(music, (p) => p.artist, (p) => minutes(p.ms));
  const trackPlays = countBy(music.filter((p) => p.ms >= COUNTS_AS_PLAY), (p) => `${p.track} — ${p.artist}`);
  const albumMin = countBy(music, (p) => (p.album ? `${p.album} — ${p.artist}` : undefined), (p) => minutes(p.ms));
  const showMin = countBy(pods, (p) => p.show, (p) => minutes(p.ms));
  const hours = hourClock(plays.map((p) => p.t), (i) => plays[i]!.ms);
  const type = chronotype(hours);
  const dayMin = countBy(plays, (p) => dayKey(p.t), (p) => minutes(p.ms));
  const bigDay = [...dayMin].sort((a, b) => b[1] - a[1])[0]!;
  const first = [...music].sort((a, b) => a.t - b.t)[0];
  const skips = data.extended ? music.filter((p) => p.skipped).length : 0;

  // "On repeat": the most plays of one song in a single day.
  const perDay = countBy(music.filter((p) => p.ms >= COUNTS_AS_PLAY), (p) => `${dayKey(p.t)}|${p.track} — ${p.artist}`);
  const repeat = [...perDay].sort((a, b) => b[1] - a[1])[0];

  const topArtists = top(artistMin, 10, (v) => hoursDisplay(v));
  const topTracks = top(trackPlays, 10, (v) => `${fmt(v)} plays`);
  const days = totalMin / 60 / 24;

  const slides: Slide[] = [
    {
      kind: 'big',
      kicker: `Spotify, ${when}`,
      value: fmt(totalMin / 60),
      unit: 'hours',
      caption: days >= 1 ? `That's ${days.toFixed(1)} full days of sound.` : `${fmt(totalMin)} minutes of sound.`,
    },
  ];
  if (topArtists[0]) slides.push({ kind: 'big', kicker: 'Your number one artist', value: topArtists[0].label, caption: `${topArtists[0].display} together. That's commitment.` });
  if (topArtists.length > 2) slides.push({ kind: 'list', kicker: 'Top artists', title: 'On heavy rotation', items: topArtists.slice(0, 5) });
  if (topTracks.length) slides.push({ kind: 'list', kicker: 'Top songs', title: topTracks[0]!.label.split(' — ')[0]!, items: topTracks.slice(0, 5) });
  slides.push({ kind: 'clock', kicker: 'Your listening clock', title: type.name, hours, caption: type.caption });
  if (repeat && repeat[1] >= 5) {
    const [day, song] = repeat[0].split('|');
    slides.push({ kind: 'quote', kicker: 'On repeat', text: song!.split(' — ')[0]!, caption: `${repeat[1]} plays on ${niceDay(day!)}. We all have that day.` });
  }
  if (data.extended && music.length > 50) {
    slides.push({ kind: 'big', kicker: 'The skip button', value: `${pct(skips, music.length)}%`, caption: `of songs got skipped. ${pct(skips, music.length) > 30 ? 'Picky.' : 'Easy to please.'}` });
  }
  slides.push({ kind: 'big', kicker: 'Most music in a day', value: hoursDisplay(bigDay[1]), caption: `on ${niceDay(bigDay[0])}.` });
  if (period === 'all' && first) {
    slides.push({ kind: 'quote', kicker: 'Where it all began', text: first.track!, caption: `by ${first.artist}, on ${niceDate(first.t)}. The first song in your data.` });
  }

  return {
    empty: false,
    headline: { label: 'hours listened', value: fmt(totalMin / 60) },
    stats: [
      { label: 'Listening time', value: hoursDisplay(totalMin) },
      { label: 'Artists', value: fmt(artistMin.size) },
      { label: 'Different songs', value: fmt(new Set(music.map((p) => `${p.track}|${p.artist}`)).size) },
      { label: 'Plays (30 s+)', value: fmt([...trackPlays.values()].reduce((a, b) => a + b, 0)) },
      ...(pods.length ? [{ label: 'Podcasts', value: hoursDisplay(minutes(pods.reduce((s, p) => s + p.ms, 0))) }] : []),
      ...(data.extended ? [{ label: 'Skip rate', value: `${pct(skips, music.length)}%` }] : []),
    ],
    slides,
    sections: [
      { kind: 'timeline', title: 'Hours per month', unit: 'hours', points: monthlySeries(plays, (p) => p.t, (p) => p.ms / 3_600_000) },
      { kind: 'bars', title: 'Top artists', note: 'By listening time', items: topArtists },
      { kind: 'bars', title: 'Top songs', note: 'Plays of 30 seconds or more', items: topTracks },
      ...(albumMin.size ? [{ kind: 'bars' as const, title: 'Top albums', items: top(albumMin, 8, (v) => hoursDisplay(v)) }] : []),
      ...(showMin.size ? [{ kind: 'bars' as const, title: 'Top podcasts', items: top(showMin, 6, (v) => hoursDisplay(v)) }] : []),
      { kind: 'clock', title: 'Listening clock', note: 'Share of listening time per hour', hours },
      { kind: 'heatmap', title: 'Your listening week', note: 'Day of week × hour', grid: heatmap(plays.map((p) => p.t)) },
      ...(data.extended
        ? [{ kind: 'bars' as const, title: 'Where you listen', items: top(countBy(plays, (p) => p.platform, (p) => minutes(p.ms)), 6, (v) => hoursDisplay(v)) }]
        : []),
    ],
    share: [
      { label: 'hours listened', value: fmt(totalMin / 60) },
      { label: 'top artist', value: topArtists[0]?.label ?? '—' },
      { label: 'top song', value: topTracks[0]?.label.split(' — ')[0] ?? '—' },
      { label: 'listening style', value: type.name },
    ],
  };
}

export const spotify: Source<SpotifyData> = {
  id: 'spotify',
  name: 'Spotify',
  verb: 'Listening',
  wants: (p) => /(StreamingHistory|Streaming_History_Audio|Streaming_History_Video|endsong)[^/]*\.json$/i.test(p),
  async parse(files: InputFile[]) {
    const rows: unknown[] = [];
    for (const f of files) {
      const data = await readJSON<unknown[]>(f);
      if (Array.isArray(data)) rows.push(...data);
    }
    const { plays, extended } = parsePlays(rows);
    if (!plays.length) return null;
    // Overlapping files (e.g. both exports dropped) would double count: de-duplicate.
    const seen = new Set<string>();
    const unique = plays.filter((p) => {
      const k = `${Math.round(p.t / 60_000)}|${p.track ?? p.episode}|${p.ms}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    unique.sort((a, b) => a.t - b.t);
    return { plays: unique, extended };
  },
  years: (d) => yearsOf(d.plays.map((p) => p.t)),
  summarize,
  guide: {
    wait: '~5 days (account data) · up to 30 days (all-time history)',
    steps: [
      'Go to spotify.com → Account → Privacy settings (or “Account privacy”).',
      'Tick “Extended streaming history” for your all-time history — best results.',
      'Or tick “Account data” for the last year only — arrives faster.',
      'Confirm the email Spotify sends. When the download email arrives, download the ZIP.',
    ],
    drop: 'The my_spotify_data.zip file as it is.',
    tip: 'Request it now — you can come back when the email arrives.',
  },
};

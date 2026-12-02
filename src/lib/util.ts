import type { ListItem, Period } from '../types.js';

// ---------------------------------------------------------------- numbers

const nf = new Intl.NumberFormat('en');
export const fmt = (n: number) => nf.format(Math.round(n));
export const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

export function compact(n: number): string {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

/** 125 → "2 h 5 min", 0.5 → "30 s" */
export function duration(minutes: number): string {
  if (minutes < 1) return `${Math.round(minutes * 60)} s`;
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m && h < 10 ? `${h} h ${m} min` : `${fmt(h)} h`;
}

export function hoursDisplay(minutes: number): string {
  const h = minutes / 60;
  return h >= 10 ? `${fmt(h)} h` : `${h.toFixed(1)} h`;
}

export function shortWait(ms: number): string {
  const s = ms / 1000;
  if (s < 60) return `${Math.round(s)} sec`;
  if (s < 3600) return `${Math.round(s / 60)} min`;
  return `${(s / 3600).toFixed(1)} h`;
}

// ---------------------------------------------------------------- time

export const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const monthKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const dayFmt = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', year: 'numeric' });
const monthFmt = new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit' });
export const niceDay = (key: string) => dayFmt.format(new Date(`${key}T12:00:00`));
export const niceMonth = (key: string) => monthFmt.format(new Date(`${key}-15T12:00:00`));
export const niceDate = (t: number) => dayFmt.format(new Date(t));

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Monday = 0 */
export const weekday = (t: number) => (new Date(t).getDay() + 6) % 7;

export function inPeriod(t: number, period: Period): boolean {
  return period === 'all' || new Date(t).getFullYear() === period;
}

export function yearsOf(times: Iterable<number>): number[] {
  const set = new Set<number>();
  for (const t of times) set.add(new Date(t).getFullYear());
  return [...set].filter((y) => y > 2000).sort((a, b) => b - a);
}

export function periodLabel(period: Period): string {
  return period === 'all' ? 'all time' : `in ${period}`;
}

export function hourClock(times: Iterable<number>, weight?: (i: number) => number): number[] {
  const hours = new Array<number>(24).fill(0);
  let i = 0;
  for (const t of times) hours[new Date(t).getHours()]! += weight ? weight(i) : 1, i++;
  return hours;
}

export function heatmap(times: Iterable<number>): number[][] {
  const grid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  for (const t of times) grid[weekday(t)]![new Date(t).getHours()]!++;
  return grid;
}

export function peakHour(hours: number[]): number {
  let best = 0;
  hours.forEach((v, i) => {
    if (v > hours[best]!) best = i;
  });
  return best;
}

export function hourName(h: number): string {
  const suffix = h < 12 ? 'AM' : 'PM';
  const n = h % 12 === 0 ? 12 : h % 12;
  return `${n} ${suffix}`;
}

export function chronotype(hours: number[]): { name: string; caption: string } {
  const total = hours.reduce((a, b) => a + b, 0) || 1;
  const night = [22, 23, 0, 1, 2, 3, 4].reduce((s, h) => s + hours[h]!, 0) / total;
  const morning = [5, 6, 7, 8, 9].reduce((s, h) => s + hours[h]!, 0) / total;
  const peak = peakHour(hours);
  if (night > 0.3) return { name: 'Night owl', caption: `${Math.round(night * 100)}% of it happened after 10 PM.` };
  if (morning > 0.25) return { name: 'Early bird', caption: `${Math.round(morning * 100)}% of it happened before 10 AM.` };
  if (peak >= 12 && peak < 17) return { name: 'Afternoon person', caption: `Your peak is ${hourName(peak)}.` };
  return { name: 'Evening regular', caption: `Your peak is ${hourName(peak)}.` };
}

/** Longest run of consecutive days present in `days` (YYYY-MM-DD keys). */
export function longestStreak(days: Iterable<string>): { length: number; start?: string; end?: string } {
  const sorted = [...new Set(days)].sort();
  let best = { length: 0 } as { length: number; start?: string; end?: string };
  let start = sorted[0];
  let len = 0;
  let prev: number | undefined;
  for (const d of sorted) {
    const t = Date.parse(`${d}T12:00:00Z`);
    if (prev !== undefined && t - prev === 86_400_000) len++;
    else {
      len = 1;
      start = d;
    }
    if (len > best.length) best = { length: len, start, end: d };
    prev = t;
  }
  return best;
}

// ---------------------------------------------------------------- collections

export function countBy<T>(items: Iterable<T>, key: (t: T) => string | undefined, weight: (t: T) => number = () => 1) {
  const m = new Map<string, number>();
  for (const it of items) {
    const k = key(it);
    if (!k) continue;
    m.set(k, (m.get(k) ?? 0) + weight(it));
  }
  return m;
}

export function top(m: Map<string, number>, n: number, display: (v: number) => string = fmt, sub?: (k: string) => string): ListItem[] {
  return [...m]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([label, value]) => ({ label, value, display: display(value), ...(sub ? { sub: sub(label) } : {}) }));
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export function monthlySeries<T>(items: T[], time: (t: T) => number, value: (t: T) => number = () => 1) {
  const m = countBy(items, (it) => monthKey(time(it)), value);
  const keys = [...m.keys()].sort();
  if (!keys.length) return [];
  // fill gaps so the timeline is honest
  const out: { label: string; value: number }[] = [];
  let [y, mo] = keys[0]!.split('-').map(Number) as [number, number];
  const last = keys[keys.length - 1]!;
  for (let guard = 0; guard < 600; guard++) {
    const k = `${y}-${String(mo).padStart(2, '0')}`;
    out.push({ label: niceMonth(k), value: m.get(k) ?? 0 });
    if (k === last) break;
    mo++;
    if (mo > 12) {
      mo = 1;
      y++;
    }
  }
  return out;
}

// ---------------------------------------------------------------- text

/** Instagram/Facebook exports store UTF-8 as Latin-1 escapes ("Ã©"). This undoes that. */
export function fixMojibake(s: string): string {
  if (!/[Â-ô][\u0080-¿]/.test(s)) return s;
  try {
    const bytes = Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return decoded;
  } catch {
    return s;
  }
}

const EMOJI = /\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*/gu;
export function emojis(text: string): string[] {
  return text.match(EMOJI) ?? [];
}

const STOP = new Set(
  `a an and are as at be but by for from has have he her his i if in is it its me my no not of on or our she so that the their them they this to us was we were what when where which who will with you your yours im i'm it's dont don't can cant can't just like ok okay yes yeah yea ya oh hai hi hey hello u ur r am do did does done get got go going gonna wanna will would could should also too very really then than there here how why all any some one two out up down now only about into over after before because been being more most other such own same few each both off again further once ha haha hahaha lol lmm hmm hm mm ok k kk na nahi hai ho hain kya ki ka ke ko se me main mai tu tum aap toh bhi to ye yeh wo woh ne par nhi haan han ji acha accha theek thik bhai bro yaar message deleted omitted media image video sticker audio document gif null`.split(/\s+/),
);

export function words(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}][\p{L}'’]{2,}/gu) ?? []).filter((w) => !STOP.has(w) && !w.startsWith('http'));
}

// ---------------------------------------------------------------- CSV

export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const t = text.replace(/^﻿/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (quoted) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export async function readJSON<T>(file: { text(): Promise<string> }): Promise<T | null> {
  try {
    return JSON.parse(await file.text()) as T;
  } catch {
    return null;
  }
}

export const basename = (p: string) => p.split(/[\\/]/).pop() ?? p;

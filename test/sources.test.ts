import { describe, expect, it } from 'vitest';
import type { InputFile } from '../src/types.js';
import { parseChat, whatsapp } from '../src/sources/whatsapp.js';
import { parsePlays, spotify } from '../src/sources/spotify.js';
import { parseHistoryHtml, youtube } from '../src/sources/youtube.js';
import { instagram } from '../src/sources/instagram.js';
import { netflix, parseNetflixCSV, splitTitle } from '../src/sources/netflix.js';
import { sources } from '../src/sources/index.js';
import { demoFiles } from '../src/demo/generate.js';
import { fixMojibake, longestStreak, parseCSV } from '../src/lib/util.js';

const f = (path: string, content: string): InputFile => ({ path, name: path.split('/').pop()!, size: content.length, text: async () => content });

describe('WhatsApp', () => {
  it('reads Android 24h, day-first', () => {
    const chat = parseChat(
      [
        '31/12/2025, 22:15 - Messages and calls are end-to-end encrypted.',
        '31/12/2025, 22:15 - Meera: happy new year 🎉',
        '31/12/2025, 22:16 - Aarav: same to you',
        'second line of the same message',
        '01/01/2026, 00:01 - Meera: <Media omitted>',
      ].join('\n'),
      'Test',
    );
    expect(chat.messages).toHaveLength(3);
    expect(chat.messages[1]!.text).toBe('same to you\nsecond line of the same message');
    expect(new Date(chat.messages[0]!.t).getDate()).toBe(31);
    expect(chat.messages[2]!.media).toBe(true);
  });

  it('reads iPhone 12h with brackets and invisible characters', () => {
    const chat = parseChat('‎[3/14/26, 9:05:12 PM] Kabir: pi day 🥧\n[3/14/26, 9:06:00 PM] Zoya: ‎image omitted', 'Pi');
    expect(chat.messages).toHaveLength(2);
    const d = new Date(chat.messages[0]!.t);
    expect([d.getMonth(), d.getDate(), d.getHours(), d.getFullYear()]).toEqual([2, 14, 21, 2026]);
    expect(chat.messages[1]!.media).toBe(true);
  });

  it('takes the chat name from the file name', async () => {
    const data = await whatsapp.parse([f('WhatsApp Chat with Mom.zip/_chat.txt', '01/02/2026, 10:00 - Mom: Hi\n01/02/2026, 10:01 - Me: Hello')]);
    expect(data!.chats[0]!.name).toBe('Mom');
  });
});

describe('Spotify', () => {
  it('reads both the simple and the extended format', () => {
    const { plays, extended } = parsePlays([
      { endTime: '2026-01-02 13:45', artistName: 'A', trackName: 'Song', msPlayed: 200000 },
      { ts: '2026-01-03T10:00:00Z', ms_played: 5000, master_metadata_track_name: 'S2', master_metadata_album_artist_name: 'B', reason_end: 'fwdbtn', platform: 'Android OS 14' },
    ]);
    expect(plays).toHaveLength(2);
    expect(extended).toBe(true);
    expect(plays[0]!.t).toBe(Date.parse('2026-01-02T13:45:00Z'));
    expect(plays[1]).toMatchObject({ skipped: true, platform: 'Android' });
  });

  it('removes duplicates when two overlapping exports are dropped', async () => {
    const row = { endTime: '2026-01-02 13:45', artistName: 'A', trackName: 'Song', msPlayed: 200000 };
    const data = await spotify.parse([f('a/StreamingHistory_music_0.json', JSON.stringify([row])), f('b/StreamingHistory_music_0.json', JSON.stringify([row]))]);
    expect(data!.plays).toHaveLength(1);
  });
});

describe('YouTube', () => {
  it('reads the HTML history (Takeout default)', () => {
    const html =
      '<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">Watched <a href="https://www.youtube.com/watch?v=abc">Origami &amp; Code</a><br><a href="https://www.youtube.com/channel/x">Chai &amp; Code</a><br>Nov 30, 2026, 10:15:32 PM IST<br></div>';
    const items = parseHistoryHtml(html);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: 'Watched Origami & Code', subtitles: [{ name: 'Chai & Code' }] });
  });

  it('separates ads, shorts and music', async () => {
    const data = await youtube.parse([
      f(
        'Takeout/YouTube and YouTube Music/history/watch-history.json',
        JSON.stringify([
          { header: 'YouTube', title: 'Watched A', titleUrl: 'https://www.youtube.com/watch?v=1', subtitles: [{ name: 'C' }], time: '2026-01-01T10:00:00Z' },
          { header: 'YouTube', title: 'Watched B', titleUrl: 'https://www.youtube.com/shorts/2', time: '2026-01-01T11:00:00Z' },
          { header: 'YouTube Music', title: 'Watched Song', titleUrl: 'https://music.youtube.com/watch?v=3', time: '2026-01-01T12:00:00Z' },
          { header: 'YouTube', title: 'Watched Ad', titleUrl: 'https://www.youtube.com/watch?v=4', time: '2026-01-01T13:00:00Z', details: [{ name: 'From Google Ads' }] },
          { header: 'YouTube', title: 'Watched a video that has been removed', time: '2026-01-01T14:00:00Z' },
        ]),
      ),
    ]);
    const w = data!.watches;
    expect(w.map((x) => [x.short, x.music, x.ad])).toEqual([
      [false, false, false],
      [true, false, false],
      [false, true, false],
      [false, false, true],
      [false, false, false],
    ]);
    expect(w[4]!.title).toBe('A video that has been removed');
  });
});

describe('Instagram', () => {
  it('fixes broken emoji/accents in exports', () => {
    // Build the broken text the way Instagram does: UTF-8 bytes read as Latin-1.
    const broken = String.fromCharCode(...new TextEncoder().encode('Café ❤️'));
    expect(broken).not.toBe('Café ❤️');
    expect(fixMojibake(broken)).toBe('Café ❤️');
    expect(fixMojibake('plain text')).toBe('plain text');
  });

  it('finds who does not follow back', async () => {
    const entry = (v: string) => ({ string_list_data: [{ value: v, timestamp: 1700000000 }] });
    const data = await instagram.parse([
      f('x/followers_1.json', JSON.stringify([entry('a'), entry('b')])),
      f('x/following.json', JSON.stringify({ relationships_following: [entry('b'), entry('c')] })),
    ]);
    const s = instagram.summarize(data!, 'all');
    expect(s.stats.find((x) => x.label === 'Not following back')!.value).toBe('1');
  });
});

describe('Netflix', () => {
  it('splits show names from episode titles', () => {
    expect(splitTitle('Stranger Things: Season 4: Chapter One: The Hellfire Club')).toEqual({ show: 'Stranger Things', episode: 'Chapter One: The Hellfire Club' });
    expect(splitTitle('Rain Check')).toEqual({ show: 'Rain Check' });
  });

  it('reads ViewingActivity.csv and skips trailers', () => {
    const d = parseNetflixCSV(
      'Profile Name,Start Time,Duration,Attributes,Title,Supplemental Video Type,Device Type,Bookmark,Latest Bookmark,Country\n' +
        'You,2026-01-02 20:00:00,00:45:00,,"Show: Season 1: Ep, with comma",,TV,00:45:00,Latest view,IN\n' +
        'You,2026-01-02 21:00:00,00:01:00,,"Show: Trailer",TRAILER,TV,00:01:00,Latest view,IN',
    );
    expect(d!.views).toHaveLength(1);
    expect(d!.views[0]).toMatchObject({ show: 'Show', episode: 'Ep, with comma', min: 45 });
  });

  it('reads the simple Title,Date download (day-first)', () => {
    const d = parseNetflixCSV('Title,Date\n"A: Season 1: B","25/12/2025"\n"Film","01/01/2026"');
    expect(d!.hasDuration).toBe(false);
    expect(new Date(d!.views[0]!.t).getMonth()).toBe(11);
  });
});

describe('helpers', () => {
  it('parses CSV with quotes and newlines', () => {
    expect(parseCSV('a,"b ""q""",c\n"multi\nline",2,3')).toEqual([
      ['a', 'b "q"', 'c'],
      ['multi\nline', '2', '3'],
    ]);
  });
  it('finds the longest daily streak', () => {
    expect(longestStreak(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-05']).length).toBe(3);
  });
});

describe('sample data runs through every parser', () => {
  for (const s of sources) {
    it(`${s.name}: parses, has years, and builds a story`, async () => {
      const files = demoFiles[s.id]();
      expect(files.every((file) => s.wants(file.path))).toBe(true);
      const data = await s.parse(files);
      expect(data).not.toBeNull();
      const years = s.years(data);
      expect(years).toEqual([2026, 2025]);
      for (const period of ['all', 2026, 2025] as const) {
        const sum = s.summarize(data, period);
        expect(sum.empty).toBe(false);
        expect(sum.slides.length).toBeGreaterThanOrEqual(4);
        expect(sum.sections.length).toBeGreaterThanOrEqual(3);
        expect(sum.share.length).toBeGreaterThanOrEqual(3);
      }
      expect(s.summarize(data, 2019).empty).toBe(true);
    });
  }
});

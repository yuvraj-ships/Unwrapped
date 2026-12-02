/**
 * Sample exports for the "Try it with sample data" buttons and for tests.
 * Everything is fictional: people, artists, channels and shows are invented.
 * The generator writes real export *files* (same formats the apps produce),
 * so the sample data goes through exactly the same parsers as real data.
 */
import type { InputFile, SourceId } from '../types.js';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type R = () => number;
const pick = <T>(r: R, list: readonly T[]) => list[Math.floor(r() * list.length)]!;
/** Pick with a Zipf-like bias toward the start of the list. */
const zipf = <T>(r: R, list: readonly T[], s = 1.1) => list[Math.min(list.length - 1, Math.floor(list.length * r() ** (1 + s * 1.6)))]!;
const between = (r: R, a: number, b: number) => a + r() * (b - a);

const START = new Date(2025, 0, 1).getTime();
const END = new Date(2026, 10, 30).getTime();
const DAY = 86_400_000;

/** A realistic hour of day: quiet nights, commute, evenings. */
function hour(r: R, profile: 'night' | 'evening' | 'commute'): number {
  const weights =
    profile === 'night'
      ? [6, 5, 3, 1, 0, 0, 0, 1, 2, 2, 2, 3, 4, 3, 3, 3, 4, 5, 6, 7, 8, 9, 10, 9]
      : profile === 'commute'
        ? [1, 0, 0, 0, 0, 1, 3, 7, 9, 6, 3, 3, 4, 3, 3, 3, 4, 6, 8, 7, 6, 6, 5, 3]
        : [2, 1, 0, 0, 0, 0, 1, 2, 3, 3, 3, 4, 5, 4, 4, 4, 5, 6, 8, 9, 10, 10, 8, 5];
  const total = weights.reduce((a, b) => a + b, 0);
  let x = r() * total;
  for (let h = 0; h < 24; h++) {
    x -= weights[h]!;
    if (x < 0) return h;
  }
  return 21;
}

const file = (path: string, content: string): InputFile => ({
  path,
  name: path.split('/').pop()!,
  size: content.length,
  text: async () => content,
});
const pad = (n: number) => String(n).padStart(2, '0');

// ------------------------------------------------------------------ WhatsApp

const WA_LINES = [
  'on my way 🏃', 'reached!', 'who is coming tonight?', 'I am in 🙋', 'haha 😂😂', 'send the pics', 'that was so good 😍',
  'did you finish the assignment?', 'not yet 😭', 'call me when free', 'okay 👍', 'happy birthday!!! 🎂🎉', 'where are we meeting?',
  'same place as last time', 'I will be 10 min late 🙏', 'lol 😂', 'this is so true', 'can we do sunday instead?', 'done ✅',
  'chai break? ☕', 'the match last night 🏏🔥', 'I cannot believe it 😱', 'good morning ☀️', 'good night 🌙', 'miss you guys ❤️',
  'whose turn to pay?', 'not me 🙃', 'see you tomorrow', 'traffic is crazy 🚗', 'ordered pizza 🍕', 'save one for me', 'movie plan? 🎬',
  'let us go to the beach this weekend 🌊', 'exam on monday 📚', 'all the best!', 'thank you 🙏', 'what are you doing?', 'nothing much',
];

function waChat(r: R, people: string[], weights: number[], density: number): string {
  const lines: string[] = [];
  const who = () => {
    let x = r() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < people.length; i++) if ((x -= weights[i]!) < 0) return people[i]!;
    return people[0]!;
  };
  for (let d = START; d <= END; d += DAY) {
    if (r() > density) continue;
    const sessions = 1 + Math.floor(r() * 3);
    for (let s = 0; s < sessions; s++) {
      const date = new Date(d);
      date.setHours(hour(r, 'night'), Math.floor(r() * 60));
      let t = date.getTime();
      const n = 3 + Math.floor(r() ** 2 * 35);
      let last = '';
      for (let i = 0; i < n; i++) {
        let from = who();
        if (from === last && r() < 0.5) from = who();
        last = from;
        const dt = new Date(t);
        const roll = r();
        const text = roll < 0.06 ? '<Media omitted>' : roll < 0.075 ? 'This message was deleted' : pick(r, WA_LINES);
        lines.push(`${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()}, ${pad(dt.getHours())}:${pad(dt.getMinutes())} - ${from}: ${text}`);
        t += between(r, 5_000, 6 * 60_000) * (from === 'Kabir' ? 3 : 1);
      }
    }
  }
  return ['01/01/2025, 00:00 - Messages and calls are end-to-end encrypted. No one outside of this chat can read or listen to them.', ...lines].join('\n');
}

function whatsapp(): InputFile[] {
  const r = rng(11);
  return [
    file('WhatsApp Chat with Paper Boat Crew 🚢.txt', waChat(r, ['Meera', 'Aarav', 'Kabir', 'Zoya', 'You'], [32, 26, 14, 12, 22], 0.72)),
    file('WhatsApp Chat with Meera.txt', waChat(r, ['Meera', 'You'], [55, 45], 0.55)),
  ];
}

// ------------------------------------------------------------------ Spotify

const ARTISTS: [string, string[]][] = [
  ['Neon Monsoon', ['Rain on Marine Drive', 'Static Hearts', 'Monsoon FM', 'Glass Rooftops', 'Late Train Home']],
  ['The Paper Boats', ['Fold Me Gently', 'Harbour Lights', 'Sinking Slowly (Happily)', 'Origami Summer']],
  ['Kavya & The Kites', ['Manjha', 'Purple Sky Over Pune', 'Tea at 3 AM', 'Rooftop Season']],
  ['Lo-Fi Ledger', ['Balance Carried Forward', 'Debit Dreams', 'Credit Union', 'Running Total']],
  ['Saffron Synth', ['Masala Disco', 'Cardamom Nights', 'Turmeric Gold']],
  ['Velvet Rickshaw', ['Three Wheels', 'Honk If You Love Me', 'Meter Down']],
  ['Aria Noor', ['Moonlit Chai', 'Letters I Never Sent', 'Second Floor Balcony', 'Velvet']],
  ['Bassline Bazaar', ['Haggle', 'Spice Market', 'Closing Time Deals']],
  ['Northbound Owls', ['Hoot', 'Midnight Highway', 'Feathers']],
  ['Coastal Static', ['Low Tide', 'Salt in the Speakers', 'Lighthouse Code']],
  ['Ishaan Ray', ['Old Photographs', 'Bangalore Rain', 'Slow Fade']],
  ['Kilowatt Kids', ['Overclocked', 'Battery Low', 'Power Cut Party']],
  ['Sitar Circuit', ['Raga.exe', 'Debug Mode', 'Infinite Loop']],
  ['Midnight Mango', ['Sticky Summer', 'Aamras', 'Orchard Lights']],
  ['Dhruv & Dune', ['Desert Wi-Fi', 'Camel Cloud', 'Mirage']],
];
const PODCASTS = ['The Build-in-Public Hour', 'Chai with Founders', 'Tiny Habits, Big Data'];

function spotify(): InputFile[] {
  const r = rng(22);
  const rows: Record<string, unknown>[] = [];
  for (let d = START; d <= END; d += DAY) {
    const n = Math.floor(between(r, 4, 26) * (new Date(d).getDay() % 6 === 0 ? 1.4 : 1));
    const date = new Date(d);
    date.setHours(hour(r, 'commute'), Math.floor(r() * 60));
    let t = date.getTime();
    for (let i = 0; i < n; i++) {
      if (r() < 0.05) {
        const ms = between(r, 10, 55) * 60_000;
        t += ms;
        rows.push({ ts: new Date(t).toISOString().replace(/\.\d+Z$/, 'Z'), platform: 'Android OS 15', ms_played: Math.round(ms), master_metadata_track_name: null, master_metadata_album_artist_name: null, master_metadata_album_album_name: null, episode_name: `Episode ${Math.floor(r() * 200)}`, episode_show_name: pick(r, PODCASTS), reason_end: 'trackdone', skipped: false });
        continue;
      }
      const [artist, tracks] = zipf(r, ARTISTS, 1.2);
      const track = zipf(r, tracks, 0.8);
      const skipped = r() < 0.18;
      const ms = skipped ? between(r, 3_000, 40_000) : between(r, 150_000, 250_000);
      t += ms + between(r, 0, 20_000);
      rows.push({
        ts: new Date(t).toISOString().replace(/\.\d+Z$/, 'Z'),
        platform: r() < 0.7 ? 'Android OS 15 API 35 (Pixel)' : 'Windows 11 (10.0.26100; x64)',
        ms_played: Math.round(ms),
        master_metadata_track_name: track,
        master_metadata_album_artist_name: artist,
        master_metadata_album_album_name: `${artist.split(' ')[0]} Sessions`,
        episode_name: null,
        episode_show_name: null,
        reason_end: skipped ? 'fwdbtn' : 'trackdone',
        skipped,
      });
    }
  }
  return [file('Spotify Extended Streaming History/Streaming_History_Audio_2025-2026_0.json', JSON.stringify(rows))];
}

// ------------------------------------------------------------------ YouTube

const CHANNELS = [
  'Chai & Code', 'Pixel Kitchen', 'Desi Science Lab', 'Budget Backpacker', 'The Cricket Desk', 'Midnight Maths', 'Paper Planes Studio',
  'Startup Bhai', 'Lo-Fi Ledger Radio', 'Plant Parent Diaries', 'Retro Game Garage', 'Street Food Atlas', 'Tiny Tech Reviews',
  'History in 10', 'Calm Coding', 'Monsoon Vlogs', 'Gadget Ghar', 'The Design Desk', 'Fitness at Home', 'Comedy Corner',
];
const TOPICS = ['in 10 minutes', 'explained', 'for beginners', 'vs', 'I tried', 'day in the life', 'review', 'challenge', 'tutorial', 'mistakes'];
const SUBJECTS = ['TypeScript', 'street food', 'monsoon trek', 'budget phone', 'IPL final', 'black holes', 'origami', 'startup pitch', 'chess opening', 'sourdough', 'React', 'Goa trip', 'pixel art', 'home workout'];

function youtube(): InputFile[] {
  const r = rng(33);
  const items: Record<string, unknown>[] = [];
  const favourites: string[] = [];
  for (let i = 0; i < 6; i++) favourites.push(`${pick(r, SUBJECTS)} ${pick(r, TOPICS)} (${pick(r, ['full guide', 'part 1', 'ultimate', '2026'])})`);
  for (let d = START; d <= END; d += DAY) {
    if (r() < 0.12) continue;
    const n = Math.floor(r() ** 1.5 * 22) + 1;
    const date = new Date(d);
    date.setHours(hour(r, 'night'), Math.floor(r() * 60));
    let t = date.getTime();
    for (let i = 0; i < n; i++) {
      t += between(r, 40_000, 18 * 60_000);
      const time = new Date(t).toISOString();
      const roll = r();
      const channel = zipf(r, CHANNELS, 1.1);
      if (roll < 0.1) {
        items.push({ header: 'YouTube Music', title: `Watched ${zipf(r, ARTISTS)[1][0]}`, titleUrl: `https://music.youtube.com/watch?v=m${Math.floor(r() * 1e6)}`, subtitles: [{ name: `${zipf(r, ARTISTS)[0]} - Topic` }], time, products: ['YouTube'] });
      } else if (roll < 0.34) {
        items.push({ header: 'YouTube', title: `Watched ${pick(r, SUBJECTS)} #shorts`, titleUrl: `https://www.youtube.com/shorts/s${Math.floor(r() * 1e6)}`, subtitles: [{ name: channel }], time, products: ['YouTube'] });
      } else if (roll < 0.355) {
        items.push({ header: 'YouTube', title: `Watched ${pick(r, SUBJECTS)} — limited offer`, titleUrl: 'https://www.youtube.com/watch?v=ad', time, details: [{ name: 'From Google Ads' }], products: ['YouTube'] });
      } else {
        const title = r() < 0.08 ? pick(r, favourites) : `${pick(r, SUBJECTS)} ${pick(r, TOPICS)}`;
        items.push({ header: 'YouTube', title: `Watched ${title}`, titleUrl: `https://www.youtube.com/watch?v=${title.length}${Math.floor(r() * 1e4)}`, subtitles: [{ name: channel }], time, products: ['YouTube'] });
      }
    }
  }
  items.reverse(); // Takeout lists newest first
  const searches = Array.from({ length: 400 }, () => ({ header: 'YouTube', title: `Searched for ${pick(r, SUBJECTS)}`, time: new Date(between(r, START, END)).toISOString() }));
  return [
    file('Takeout/YouTube and YouTube Music/history/watch-history.json', JSON.stringify(items)),
    file('Takeout/YouTube and YouTube Music/history/search-history.json', JSON.stringify(searches)),
  ];
}

// ------------------------------------------------------------------ Instagram

const FIRST = ['aarav', 'meera', 'kabir', 'zoya', 'ishaan', 'anaya', 'vihaan', 'diya', 'arjun', 'sara', 'rohan', 'tara', 'dev', 'nisha', 'kian', 'riya'];
const LAST = ['.clicks', '_travels', '.codes', '_eats', '.art', '_fit', '.music', '_daily', '.studio', '_kp', '.reads', '_xo'];
const ADVERTISERS = ['Paper Boat Travel Co.', 'ChaiCart', 'PixelPrint', 'Monsoon Shoes', 'Kite Fintech', 'Desi Denim', 'BrightLearn Academy', 'GadgetGhar Store', 'UrbanPlant', 'FitBox', 'Ledger Bank (demo)', 'Saffron Foods', 'StreamNest', 'CodeCamp Online', 'HomeHearth Decor'];
const TOPIC_LIST = ['Street food', 'Cricket', 'Budget travel', 'Web development', 'Indie music', 'Photography', 'Sneakers', 'Personal finance', 'Memes', 'Startups', 'Fitness', 'Anime'];

function instagram(): InputFile[] {
  const r = rng(44);
  const handle = () => `${pick(r, FIRST)}${pick(r, LAST)}${r() < 0.4 ? Math.floor(r() * 99) : ''}`;
  const pool = [...new Set(Array.from({ length: 900 }, handle))];
  const followers = pool.slice(0, 430);
  const following = [...pool.slice(60, 470), ...pool.slice(700, 790)];
  const entry = (value: string) => ({ title: '', media_list_data: [], string_list_data: [{ href: `https://www.instagram.com/${value}`, value, timestamp: Math.floor(between(r, START - 400 * DAY, END) / 1000) }] });

  const me = 'You';
  const friends = ['Meera', 'Aarav', 'Zoya', 'Kabir', 'Ishaan', 'Diya'];
  const threads = friends.map((f, i) => {
    const msgs: { sender_name: string; timestamp_ms: number; content: string }[] = [];
    const count = Math.round(1400 / (i + 1) ** 0.9);
    for (let k = 0; k < count; k++) {
      const d = new Date(between(r, START, END));
      d.setHours(hour(r, 'night'), Math.floor(r() * 60));
      msgs.push({ sender_name: r() < 0.5 ? me : f, timestamp_ms: d.getTime(), content: pick(r, WA_LINES) });
    }
    msgs.sort((a, b) => b.timestamp_ms - a.timestamp_ms);
    return file(`instagram-demo/your_instagram_activity/messages/inbox/${f.toLowerCase()}_${1000 + i}/message_1.json`, JSON.stringify({ participants: [{ name: f }, { name: me }], messages: msgs, title: f }));
  });
  const group = (() => {
    const msgs = Array.from({ length: 900 }, () => {
      const d = new Date(between(r, START, END));
      d.setHours(hour(r, 'evening'));
      return { sender_name: pick(r, [me, ...friends.slice(0, 4)]), timestamp_ms: d.getTime(), content: pick(r, WA_LINES) };
    });
    return file('instagram-demo/your_instagram_activity/messages/inbox/paperboatcrew_2000/message_1.json', JSON.stringify({ participants: [me, ...friends.slice(0, 4)].map((name) => ({ name })), messages: msgs, title: 'Paper Boat Crew 🚢' }));
  })();
  const likes = Array.from({ length: 1700 }, () => ({ title: handle(), string_list_data: [{ href: 'https://www.instagram.com/p/x', value: '👍', timestamp: Math.floor(between(r, START, END) / 1000) }] }));
  const ads = ADVERTISERS.flatMap((a) => [a, ...Array.from({ length: 8 }, (_, i) => `${a.split(' ')[0]} Partner ${i + 1}`)]);

  return [
    file('instagram-demo/connections/followers_and_following/followers_1.json', JSON.stringify(followers.map(entry))),
    file('instagram-demo/connections/followers_and_following/following.json', JSON.stringify({ relationships_following: following.map(entry) })),
    ...threads,
    group,
    file('instagram-demo/your_instagram_activity/likes/liked_posts.json', JSON.stringify({ likes_media_likes: likes })),
    file('instagram-demo/ads_information/instagram_ads_and_businesses/advertisers_using_your_activity_or_information.json', JSON.stringify({ ig_custom_audiences_all_types: ads.map((advertiser_name) => ({ advertiser_name, has_data_file_custom_audience: true })) })),
    file('instagram-demo/preferences/your_topics/your_topics.json', JSON.stringify({ topics_your_topics: TOPIC_LIST.map((n) => ({ string_map_data: { Name: { href: '', value: n, timestamp: 0 } } })) })),
    file('instagram-demo/personal_information/personal_information/personal_information.json', JSON.stringify({ profile_user: [{ string_map_data: { Username: { value: 'paperboat.demo' }, Name: { value: me } } }] })),
  ];
}

// ------------------------------------------------------------------ Netflix

const SHOWS: [string, number, number][] = [
  // name, seasons, episodes per season
  ['The Monsoon Files', 3, 8],
  ['Ledger & Lies', 2, 10],
  ['Kites Over Kolkata', 1, 6],
  ['Origami Detectives', 2, 9],
  ['Space Chai', 1, 8],
  ['The Last Rickshaw', 1, 5],
];
const FILMS = ['Paper Boat Summer', 'Midnight Mango', 'The Great Indian Startup', 'Rain Check', 'Hold the Chai'];

function netflix(): InputFile[] {
  const r = rng(55);
  const rows: string[] = ['Profile Name,Start Time,Duration,Attributes,Title,Supplemental Video Type,Device Type,Bookmark,Latest Bookmark,Country'];
  const devices = ['Samsung 2024 Smart TV', 'Android Phone', 'Chrome PC (Cadmium)', 'iPad'];
  const progress = SHOWS.map(() => ({ s: 1, e: 1 }));
  for (let d = START; d <= END; d += DAY) {
    if (r() < 0.55) continue;
    const date = new Date(d);
    date.setHours(Math.max(19, hour(r, 'night')) % 24, Math.floor(r() * 60));
    let t = date.getTime();
    const binge = r() < 0.12 ? 5 : 1 + Math.floor(r() * 3);
    const si = Math.floor(r() ** 1.6 * SHOWS.length);
    const [show, seasons, eps] = SHOWS[si]!;
    const device = zipf(r, devices);
    for (let i = 0; i < binge; i++) {
      const p = progress[si]!;
      const movie = r() < 0.08;
      const title = movie ? pick(r, FILMS) : `${show}: Season ${p.s}: Episode ${p.e}`;
      const minutes = movie ? between(r, 85, 140) : between(r, 22, 52);
      const iso = new Date(t).toISOString().replace('T', ' ').slice(0, 19);
      const dur = `${pad(Math.floor(minutes / 60))}:${pad(Math.floor(minutes % 60))}:${pad(Math.floor(r() * 60))}`;
      rows.push(`${r() < 0.85 ? 'You' : 'Family'},${iso},${dur},,"${title}",,${device},${dur},Not latest view,IN (India)`);
      if (r() < 0.04) rows.push(`You,${iso},00:00:31,Autoplayed: user action: None;,"${show}: Trailer",TRAILER,${device},00:00:31,Not latest view,IN (India)`);
      t += minutes * 60_000 + 60_000;
      if (!movie) {
        p.e++;
        if (p.e > eps) {
          p.e = 1;
          p.s = p.s >= seasons ? 1 : p.s + 1;
        }
      }
    }
  }
  return [file('netflix-report/CONTENT_INTERACTION/ViewingActivity.csv', rows.join('\n'))];
}

export const demoFiles: Record<SourceId, () => InputFile[]> = { whatsapp, spotify, youtube, instagram, netflix };

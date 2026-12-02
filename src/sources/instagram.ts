import type { InputFile, Period, Slide, Source, Summary } from '../types.js';
import {
  chronotype,
  countBy,
  fixMojibake,
  fmt,
  heatmap,
  hourClock,
  inPeriod,
  monthlySeries,
  periodLabel,
  readJSON,
  top,
  yearsOf,
} from '../lib/util.js';

export interface IgMessage {
  t: number;
  from: string;
}
export interface IgThread {
  title: string;
  participants: string[];
  messages: IgMessage[];
}
export interface InstagramData {
  username?: string;
  /** Display name used in DMs (sender_name), if we could work it out. */
  me?: string;
  followers: { name: string; t: number }[];
  following: { name: string; t: number }[];
  threads: IgThread[];
  likes: number[];
  comments: number[];
  advertisers: string[];
  topics: string[];
}

interface StringListEntry {
  title?: string;
  string_list_data?: { href?: string; value?: string; timestamp?: number }[];
}

function people(list: StringListEntry[] | undefined): { name: string; t: number }[] {
  return (list ?? [])
    .map((e) => {
      const d = e.string_list_data?.[0];
      const name = fixMojibake(d?.value || e.title || d?.href?.split('/').filter(Boolean).pop() || '');
      return { name, t: (d?.timestamp ?? 0) * 1000 };
    })
    .filter((p) => p.name);
}

/** Search any JSON value for arrays of "Name" string_map_data entries (topics files change shape often). */
function topicNames(value: unknown): string[] {
  const out: string[] = [];
  const visit = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      const smd = o.string_map_data as Record<string, { value?: string }> | undefined;
      if (smd?.Name?.value) out.push(fixMojibake(smd.Name.value));
      else Object.values(o).forEach(visit);
    }
  };
  visit(value);
  return out;
}

const name = (p: string) => p.split('/').pop() ?? p;

export async function parseInstagram(files: InputFile[]): Promise<InstagramData | null> {
  const data: InstagramData = { followers: [], following: [], threads: [], likes: [], comments: [], advertisers: [], topics: [] };
  let found = false;
  for (const f of files) {
    const n = name(f.path);
    if (/^followers(_\d+)?\.json$/i.test(n)) {
      const j = await readJSON<StringListEntry[] | { relationships_followers?: StringListEntry[] }>(f);
      data.followers.push(...people(Array.isArray(j) ? j : j?.relationships_followers));
      found = true;
    } else if (/^following\.json$/i.test(n)) {
      const j = await readJSON<{ relationships_following?: StringListEntry[] } | StringListEntry[]>(f);
      data.following.push(...people(Array.isArray(j) ? j : j?.relationships_following));
      found = true;
    } else if (/^message_\d+\.json$/i.test(n) && /inbox/i.test(f.path)) {
      const j = await readJSON<{ participants?: { name: string }[]; title?: string; messages?: { sender_name?: string; timestamp_ms?: number }[] }>(f);
      if (!j?.messages) continue;
      const folder = f.path.split('/').slice(-2, -1)[0] ?? '';
      const participants = (j.participants ?? []).map((p) => fixMojibake(p.name));
      const msgs = j.messages.filter((m) => m.sender_name && m.timestamp_ms).map((m) => ({ t: m.timestamp_ms!, from: fixMojibake(m.sender_name!) }));
      // A conversation is split into message_1.json, message_2.json…: merge by folder.
      const key = folder || fixMojibake(j.title ?? participants.join(', '));
      const existing = data.threads.find((t) => t.title === key);
      if (existing) existing.messages.push(...msgs);
      else data.threads.push({ title: key, participants, messages: msgs });
      found = true;
    } else if (/^liked_posts\.json$/i.test(n)) {
      const j = await readJSON<{ likes_media_likes?: StringListEntry[] }>(f);
      for (const l of j?.likes_media_likes ?? []) data.likes.push((l.string_list_data?.[0]?.timestamp ?? 0) * 1000);
      found = true;
    } else if (/^post_comments(_\d+)?\.json$/i.test(n)) {
      const j = await readJSON<unknown>(f);
      const arr = Array.isArray(j) ? j : ((j as { comments_media_comments?: unknown[] })?.comments_media_comments ?? []);
      for (const c of arr as { string_map_data?: { Time?: { timestamp?: number } } }[]) data.comments.push((c.string_map_data?.Time?.timestamp ?? 0) * 1000);
      found = true;
    } else if (/^advertisers_using_your_activity_or_information\.json$/i.test(n)) {
      const j = await readJSON<{ ig_custom_audiences_all_types?: { advertiser_name?: string }[] }>(f);
      data.advertisers.push(...(j?.ig_custom_audiences_all_types ?? []).map((a) => fixMojibake(a.advertiser_name ?? '')).filter(Boolean));
      found = true;
    } else if (/^(your_topics|recommended_topics)\.json$/i.test(n)) {
      data.topics.push(...topicNames(await readJSON<unknown>(f)));
      found = true;
    } else if (/^personal_information\.json$/i.test(n)) {
      const j = await readJSON<{ profile_user?: { string_map_data?: Record<string, { value?: string }> }[] }>(f);
      const smd = j?.profile_user?.[0]?.string_map_data;
      if (smd?.Username?.value) data.username = fixMojibake(smd.Username.value);
      if (smd?.Name?.value) data.me = fixMojibake(smd.Name.value);
      found = true;
    }
  }
  if (!found) return null;
  data.threads.forEach((t) => t.messages.sort((a, b) => a.t - b.t));
  data.topics = [...new Set(data.topics)];
  data.advertisers = [...new Set(data.advertisers)];
  // Who is "me" in DMs? The sender present in nearly every conversation.
  if (!data.me && data.threads.length > 1) {
    const presence = countBy(data.threads.flatMap((t) => [...new Set(t.messages.map((m) => m.from))]), (n) => n);
    const best = [...presence].sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] >= data.threads.length * 0.6) data.me = best[0];
  }
  return data;
}

function summarize(data: InstagramData, period: Period): Summary {
  const when = periodLabel(period);
  const followerNames = new Set(data.followers.map((f) => f.name.toLowerCase()));
  const followingNames = new Set(data.following.map((f) => f.name.toLowerCase()));
  const notBack = data.following.filter((f) => !followerNames.has(f.name.toLowerCase()));
  const fans = data.followers.filter((f) => !followingNames.has(f.name.toLowerCase()));
  const newFollowers = data.followers.filter((f) => f.t && inPeriod(f.t, period)).length;

  const threads = data.threads
    .map((t) => ({ ...t, messages: t.messages.filter((m) => inPeriod(m.t, period)) }))
    .filter((t) => t.messages.length);
  const msgs = threads.flatMap((t) => t.messages);
  const mine = data.me ? msgs.filter((m) => m.from === data.me).length : 0;
  const people = countBy(threads.filter((t) => t.participants.length <= 2), (t) => t.participants.find((p) => p !== data.me) ?? t.title, (t) => t.messages.length);
  const topPeople = top(people, 8, (v) => `${fmt(v)} messages`);
  const groups = threads.filter((t) => t.participants.length > 2);
  const likes = data.likes.filter((t) => t && inPeriod(t, period));
  const comments = data.comments.filter((t) => t && inPeriod(t, period));
  const hours = hourClock(msgs.map((m) => m.t));
  const type = chronotype(hours);

  // Followers, advertisers and topics have no date, so a specific year needs dated activity to count.
  const nothing =
    period === 'all'
      ? !msgs.length && !likes.length && !data.followers.length && !data.advertisers.length && !data.topics.length
      : !msgs.length && !likes.length && !comments.length;
  if (nothing) return { empty: true, headline: { label: 'messages', value: '0' }, stats: [], slides: [], sections: [], share: [] };

  const slides: Slide[] = [];
  if (msgs.length) slides.push({ kind: 'big', kicker: `Instagram DMs, ${when}`, value: fmt(msgs.length), unit: 'messages', caption: `in ${fmt(threads.length)} conversations${mine ? `. ${fmt(mine)} of them were yours` : ''}.` });
  if (topPeople[0]) slides.push({ kind: 'big', kicker: 'Most messaged', value: topPeople[0].label, caption: `${topPeople[0].display} back and forth.` });
  if (topPeople.length > 2) slides.push({ kind: 'list', kicker: 'Top DMs', title: 'Who you talk to', items: topPeople.slice(0, 5) });
  if (data.followers.length) slides.push({ kind: 'big', kicker: 'Followers', value: fmt(data.followers.length), unit: 'followers', caption: `You follow ${fmt(data.following.length)}. ${period !== 'all' && newFollowers ? `${fmt(newFollowers)} followed you ${when}.` : ''}` });
  if (notBack.length) slides.push({ kind: 'big', kicker: 'Not following back', value: fmt(notBack.length), unit: 'accounts', caption: 'you follow don’t follow you back. Brands and famous people count too.' });
  if (likes.length) slides.push({ kind: 'big', kicker: 'Likes', value: fmt(likes.length), unit: 'likes', caption: `${comments.length ? `plus ${fmt(comments.length)} comments` : 'given'} ${when}.` });
  if (msgs.length) slides.push({ kind: 'clock', kicker: 'When you DM', title: type.name, hours, caption: type.caption });
  if (data.advertisers.length) slides.push({ kind: 'big', kicker: 'Who has your data', value: fmt(data.advertisers.length), unit: 'advertisers', caption: 'uploaded a list with you on it, or used your activity to target you.' });
  if (data.topics.length) slides.push({ kind: 'list', kicker: 'What Instagram thinks you like', title: 'Your ad interests', items: data.topics.slice(0, 6).map((t, i) => ({ label: t, value: 6 - i, display: '' })) });

  return {
    empty: false,
    headline: msgs.length ? { label: 'DMs', value: fmt(msgs.length) } : { label: 'followers', value: fmt(data.followers.length) },
    stats: [
      { label: 'Followers', value: fmt(data.followers.length) },
      { label: 'Following', value: fmt(data.following.length) },
      { label: 'Not following back', value: fmt(notBack.length) },
      { label: 'DMs', value: fmt(msgs.length) },
      { label: 'Likes given', value: fmt(likes.length) },
      { label: 'Advertisers with your data', value: fmt(data.advertisers.length) },
    ],
    slides,
    sections: [
      ...(msgs.length ? [{ kind: 'timeline' as const, title: 'DMs per month', unit: 'messages', points: monthlySeries(msgs, (m) => m.t) }] : []),
      ...(topPeople.length ? [{ kind: 'bars' as const, title: 'Top DMs', items: topPeople }] : []),
      ...(groups.length ? [{ kind: 'bars' as const, title: 'Busiest group chats', items: top(countBy(groups, (g) => g.title, (g) => g.messages.length), 6, (v) => `${fmt(v)} messages`) }] : []),
      ...(msgs.length ? [{ kind: 'heatmap' as const, title: 'Your DM week', note: 'Day of week × hour', grid: heatmap(msgs.map((m) => m.t)) }] : []),
      ...(likes.length ? [{ kind: 'timeline' as const, title: 'Likes per month', unit: 'likes', points: monthlySeries(likes, (t) => t) }] : []),
      ...(notBack.length
        ? [{ kind: 'chips' as const, title: `You follow, they don’t follow back (${fmt(notBack.length)})`, note: 'Only you can see this', items: notBack.slice(0, 200).map((p) => p.name) }]
        : []),
      ...(fans.length ? [{ kind: 'chips' as const, title: `Follow you, you don’t follow back (${fmt(fans.length)})`, items: fans.slice(0, 200).map((p) => p.name) }] : []),
      ...(data.topics.length ? [{ kind: 'chips' as const, title: 'Interests Instagram assigned to you', items: data.topics }] : []),
      ...(data.advertisers.length
        ? [{ kind: 'chips' as const, title: `Advertisers using your data (${fmt(data.advertisers.length)})`, items: data.advertisers.slice(0, 300) }]
        : []),
    ],
    share: [
      ...(msgs.length ? [{ label: 'DMs', value: fmt(msgs.length) }] : []),
      ...(topPeople[0] ? [{ label: 'most messaged', value: topPeople[0].label }] : []),
      { label: 'followers', value: fmt(data.followers.length) },
      ...(data.advertisers.length ? [{ label: 'advertisers with my data', value: fmt(data.advertisers.length) }] : [{ label: 'likes given', value: fmt(likes.length) }]),
    ].slice(0, 4),
  };
}

export const instagram: Source<InstagramData> = {
  id: 'instagram',
  name: 'Instagram',
  verb: 'Scrolling',
  wants: (p) =>
    /\.json$/i.test(p) &&
    (/(^|\/)(followers(_\d+)?|following|liked_posts|post_comments(_\d+)?|advertisers_using_your_activity_or_information|your_topics|recommended_topics|personal_information)\.json$/i.test(p) ||
      /inbox\/[^/]+\/message_\d+\.json$/i.test(p)),
  parse: parseInstagram,
  years: (d) => yearsOf([...d.threads.flatMap((t) => t.messages.map((m) => m.t)), ...d.likes.filter(Boolean)]),
  summarize,
  guide: {
    wait: 'Up to 48 hours',
    steps: [
      'In Instagram: Profile → ☰ menu → Accounts Center → Your information and permissions.',
      'Tap “Download your information” → Download or transfer information → pick your Instagram account.',
      'Choose “Some of your information” → select Messages, Followers and following, Likes, Ads information, Personal information.',
      'Choose “Download to device”, Date range: All time, Format: JSON (important!), Media quality: Low.',
      'Instagram sends a notification when it’s ready. Download the ZIP.',
    ],
    drop: 'The instagram-….zip file (drop all parts if it was split).',
    tip: 'Pick JSON, not HTML. Low media quality keeps the file small.',
  },
};

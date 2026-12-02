import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/fraunces/wght-italic.css';
import '@fontsource-variable/caveat';
import '@fontsource-variable/instrument-sans';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './style.css';
import './design.css';

import type { InputFile, Period, SourceId, Summary } from './types.js';
import { byId, sources, wantedByAny } from './sources/index.js';
import { collect, filesFromDrop, filesFromInput } from './ingest/collect.js';
import { demoFiles } from './demo/generate.js';
import { $, h, svg } from './ui/dom.js';
import { glyph, themes, themeVars } from './ui/themes.js';
import { clockSvg, renderSection } from './ui/charts.js';
import { bento, heroStage, ticker } from './ui/showcase.js';
import { confetti, parallax, revealOnScroll } from './ui/fx.js';
import { playStory, type StorySlide } from './ui/story.js';
import { renderCard, shareOrDownload, type CardRow } from './ui/share.js';

const REPO = 'https://github.com/yuvraj-ships/Unwrapped';

// ---------------------------------------------------------------------------- state

interface Loaded {
  id: SourceId;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  sample: boolean;
}
/** Everything lives in memory only. Close the tab and it is gone. */
const loaded = new Map<SourceId, Loaded>();
let period: Period = 'all';

const app = $('#app');
const summaryOf = (id: SourceId): Summary => byId(id).summarize(loaded.get(id)!.data, period);
const ordered = () => sources.filter((s) => loaded.has(s.id));

function allYears(): number[] {
  const set = new Set<number>();
  for (const l of loaded.values()) for (const y of byId(l.id).years(l.data)) set.add(y);
  return [...set].sort((a, b) => b - a);
}

function setDefaultPeriod() {
  const years = allYears();
  // Default to the latest full-ish year, like Wrapped; fall back to all time.
  period = years[0] ?? 'all';
}

const periodText = (p: Period = period) => (p === 'all' ? 'All time' : String(p));

// ---------------------------------------------------------------------------- routing

function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [page, id] = hash.split('/');
  document.body.classList.remove('on-landing');
  if (page === 'you' && loaded.size) renderDashboard();
  else if (page === 'app' && id && loaded.has(id as SourceId)) renderDetail(id as SourceId);
  else renderLanding();
  window.scrollTo({ top: 0 });
}
const go = (hash: string) => {
  if (location.hash === hash) route();
  else location.hash = hash;
};
window.addEventListener('hashchange', route);

// ---------------------------------------------------------------------------- loading

const toastHost = h('div', { className: 'toasts', 'aria-live': 'polite' });
document.body.append(toastHost);
function toast(text: string, tone: 'ok' | 'warn' = 'ok') {
  const t = h('div', { className: `toast ${tone}` }, text);
  toastHost.append(t);
  setTimeout(() => t.classList.add('out'), 4200);
  setTimeout(() => t.remove(), 4700);
}

const progress = h('div', { className: 'progress', hidden: true }, h('div', { className: 'progress-card' }, h('span', { className: 'spinner' }), h('p', { className: 'progress-text' }, 'Unwrapping…'), h('span', { className: 'progress-bar' }, h('span'))));
document.body.append(progress);
function setProgress(text: string | null, fraction = 0) {
  progress.hidden = text === null;
  if (text) {
    $('.progress-text', progress).textContent = text;
    ($('.progress-bar span', progress) as HTMLElement).style.width = `${Math.round(fraction * 100)}%`;
  }
}

async function ingest(files: InputFile[], sample: boolean): Promise<SourceId[]> {
  const added: SourceId[] = [];
  for (const s of sources) {
    const mine = files.filter((f) => s.wants(f.path));
    if (!mine.length) continue;
    setProgress(`Reading your ${s.name} data…`, 0.95);
    await new Promise((r) => setTimeout(r, 30)); // let the UI paint
    try {
      const data = await s.parse(mine);
      if (data) {
        loaded.set(s.id, { id: s.id, data, sample });
        added.push(s.id);
      }
    } catch (err) {
      console.error(err);
      toast(`Couldn’t read the ${s.name} files. Is it the right export?`, 'warn');
    }
  }
  return added;
}

async function loadUserFiles(items: { file: File; path: string }[]) {
  if (!items.length) return;
  try {
    setProgress('Opening your files…', 0.05);
    const files = await collect(items, wantedByAny, (name, f) => setProgress(`Unpacking ${name}…`, f * 0.9));
    const added = await ingest(files, false);
    setProgress(null);
    if (!added.length) {
      toast('Couldn’t find any app data in that. The guides show which file to pick.', 'warn');
      return;
    }
    toast(`Done. Found ${added.map((id) => byId(id).name).join(' and ')}.`);
    confetti(added.map((id) => themes[id].accent));
    setDefaultPeriod();
    go(added.length === 1 && loaded.size === 1 ? `#/app/${added[0]}` : '#/you');
  } catch (err) {
    console.error(err);
    setProgress(null);
    toast('That file didn’t open. If it’s a ZIP, it may not have finished downloading.', 'warn');
  }
}

async function loadSamples(ids: SourceId[] = sources.map((s) => s.id)) {
  setProgress('Generating sample data…', 0.4);
  await new Promise((r) => setTimeout(r, 30));
  await ingest(ids.flatMap((id) => demoFiles[id]()), true);
  setProgress(null);
  setDefaultPeriod();
}

const picker = (folder = false) => {
  const input = h('input', { type: 'file', multiple: true, accept: folder ? undefined : '.zip,.json,.csv,.txt,.html' });
  if (folder) input.setAttribute('webkitdirectory', '');
  input.addEventListener('change', () => void loadUserFiles(filesFromInput(input.files)));
  input.click();
};

// Drop anywhere.
let depth = 0;
addEventListener('dragenter', (e) => {
  if (!e.dataTransfer?.types.includes('Files')) return;
  e.preventDefault();
  depth++;
  document.body.classList.add('dragging');
});
addEventListener('dragleave', () => {
  if (--depth <= 0) {
    depth = 0;
    document.body.classList.remove('dragging');
  }
});
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', async (e) => {
  e.preventDefault();
  depth = 0;
  document.body.classList.remove('dragging');
  if (e.dataTransfer) await loadUserFiles(await filesFromDrop(e.dataTransfer));
});

// ---------------------------------------------------------------------------- story + share

function storyFor(ids: SourceId[]): StorySlide[] {
  const slides: StorySlide[] = [];
  const when = period === 'all' ? 'All of it' : String(period);
  const usable = ids.filter((id) => !summaryOf(id).empty);
  if (usable.length > 1) slides.push({ theme: 'all', kind: 'cover', title: when === 'All of it' ? 'All of it,\nunwrapped.' : `${when},\nunwrapped.`, sub: `${usable.length} apps, one person.` });
  for (const id of usable) {
    const s = byId(id);
    const all = summaryOf(id).slides;
    if (usable.length > 1) {
      // The combined story stays short and punchy: each app's best three moments.
      // Each app's own story (from its page) still has every slide.
      slides.push({ theme: id, kind: 'app', name: s.name, verb: s.verb });
      for (const sl of all.slice(0, 3)) slides.push({ theme: id, slide: sl });
    } else {
      slides.push({ theme: id, kind: 'cover', title: `${when}\non ${s.name}.`, sub: s.verb });
      for (const sl of all) slides.push({ theme: id, slide: sl });
    }
  }
  slides.push({
    theme: usable.length === 1 ? usable[0]! : 'all',
    kind: 'outro',
    title: period === 'all' ? 'Your story so far.' : `Your ${period}.`,
    rows: usable.map((id) => ({ label: byId(id).verb, value: `${summaryOf(id).headline.value} ${summaryOf(id).headline.label}`, theme: id })),
    onShare: () => saveCard(usable.length === 1 ? usable[0]! : 'all'),
  });
  return slides;
}

async function saveCard(which: SourceId | 'all') {
  const when = period === 'all' ? 'All time' : String(period);
  let rows: CardRow[];
  let title: string;
  if (which === 'all') {
    title = period === 'all' ? 'My life online,\nunwrapped' : `My ${period},\nunwrapped`;
    rows = ordered()
      .filter((s) => !summaryOf(s.id).empty)
      .map((s) => ({ label: `${s.verb} · ${s.name}`, value: `${summaryOf(s.id).headline.value} ${summaryOf(s.id).headline.label}`, color: themes[s.id].accent }));
  } else {
    title = `My ${period === 'all' ? 'all-time' : period}\non ${byId(which).name}`;
    rows = summaryOf(which).share.map((s) => ({ label: s.label, value: s.value }));
  }
  try {
    const blob = await renderCard({ theme: which, kicker: `unwrapped · ${when}`, title, rows });
    const how = await shareOrDownload(blob, `unwrapped-${which}-${String(period)}.png`);
    toast(how === 'shared' ? 'Shared.' : 'Saved to your downloads.');
  } catch (err) {
    console.error(err);
    toast('This browser couldn’t make the image. Try Chrome or Safari.', 'warn');
  }
}

// ---------------------------------------------------------------------------- shared bits

function periodControl(onChange: () => void): HTMLElement {
  const options: Period[] = [...allYears(), 'all'];
  return h(
    'div',
    { className: 'seg', role: 'radiogroup', 'aria-label': 'Time period' },
    options.map((p) => {
      const b = h('button', { type: 'button', role: 'radio', className: p === period ? 'on' : '', 'aria-checked': String(p === period) }, periodText(p));
      b.addEventListener('click', () => {
        period = p;
        onChange();
      });
      return b;
    }),
  );
}

function openGuide(id: SourceId) {
  const s = byId(id);
  const dlg = h('dialog', { className: 'guide', style: themeVars(id) });
  const choose = h('button', { className: 'btn primary', type: 'button' }, 'Choose my file');
  const sample = h('button', { className: 'btn ghost', type: 'button' }, 'Try sample data');
  const close = h('button', { className: 'guide-close', type: 'button', 'aria-label': 'Close' }, '×');
  dlg.append(
    close,
    h('div', { className: 'guide-head' }, h('span', { className: 'guide-glyph' }, svg(glyph(id, 40))), h('div', {}, h('p', { className: 'eyebrow' }, s.verb), h('h2', {}, `Get your ${s.name} data`))),
    h('p', { className: 'guide-wait' }, h('b', {}, 'Arrives: '), s.guide.wait),
    h('ol', { className: 'guide-steps' }, s.guide.steps.map((st) => h('li', {}, st))),
    h('p', { className: 'guide-drop' }, h('b', {}, 'Then drop here: '), s.guide.drop),
    ...(s.guide.tip ? [h('p', { className: 'guide-tip' }, s.guide.tip)] : []),
    h('div', { className: 'guide-actions' }, choose, sample),
  );
  document.body.append(dlg);
  dlg.showModal();
  const shut = () => {
    dlg.close();
    dlg.remove();
  };
  close.addEventListener('click', shut);
  dlg.addEventListener('click', (e) => e.target === dlg && shut());
  dlg.addEventListener('cancel', () => dlg.remove());
  choose.addEventListener('click', () => {
    shut();
    picker();
  });
  sample.addEventListener('click', async () => {
    shut();
    await loadSamples([id]);
    go(`#/app/${id}`);
  });
}

// ---------------------------------------------------------------------------- landing

function renderLanding() {
  document.title = 'Unwrapped: your year in every app';
  const rotating = h('span', { className: 'rotator' }, h('span', { className: 'rot-word' }, 'Spotify'));
  let ri = 0;
  const rotate = setInterval(() => {
    if (!rotating.isConnected) return clearInterval(rotate);
    ri = (ri + 1) % sources.length;
    const s = sources[ri]!;
    rotating.replaceChildren(h('span', { className: 'rot-word swap', style: `--c:${themes[s.id].accent}` }, s.name));
  }, 2200);
  (rotating.firstElementChild as HTMLElement).setAttribute('style', `--c:${themes.spotify.accent}`);

  const playSample = h('button', { className: 'btn primary big', type: 'button' }, svg('<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>'), 'Play the sample');
  playSample.addEventListener('click', async () => {
    await loadSamples();
    go('#/you');
    await playStory(storyFor(ordered().map((s) => s.id)));
  });
  const ownData = h('a', { className: 'btn ghost big', href: '#apps' }, 'Use my own data');
  ownData.addEventListener('click', (e) => {
    e.preventDefault();
    $('#apps').scrollIntoView({ behavior: 'smooth' });
  });

  const stage = heroStage();
  stage.append(
    h(
      'p',
      { className: 'margin-note hand hero-note', 'aria-hidden': 'true' },
      'it plays like a story',
      svg('<svg width="64" height="44" viewBox="0 0 64 44" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 38c12-2 30-8 44-26"/><path d="M38 9l10 2 0 11"/></svg>'),
    ),
  );

  const drop = h(
    'div',
    { className: 'dropzone' },
    h('div', { className: 'dz-icon', 'aria-hidden': 'true' }, svg('<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m0 0L7 8m5-5 5 5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>')),
    h('div', {}, h('p', { className: 'dz-title' }, 'Drop the files anywhere on this page'), h('p', { className: 'dz-sub' }, 'A ZIP, a folder or a single file. Several apps at once is fine, we sort them out.')),
    h('div', { className: 'dz-actions' }),
  );
  const chooseFiles = h('button', { className: 'btn primary', type: 'button' }, 'Choose files');
  const chooseFolder = h('button', { className: 'btn ghost', type: 'button' }, 'Choose a folder');
  chooseFiles.addEventListener('click', () => picker());
  chooseFolder.addEventListener('click', () => picker(true));
  $('.dz-actions', drop).append(chooseFiles, chooseFolder);

  const tiles = sources.map((s) => {
    const howTo = h('button', { className: 'btn on-dark small', type: 'button' }, 'How to get it');
    const sample = h('button', { className: 'link', type: 'button' }, 'or see a sample');
    howTo.addEventListener('click', () => openGuide(s.id));
    sample.addEventListener('click', async () => {
      await loadSamples([s.id]);
      go(`#/app/${s.id}`);
    });
    const status = loaded.has(s.id) ? h('span', { className: 'tile-ok' }, 'Loaded') : h('span', { className: 'tile-wait mono' }, s.guide.wait.split(/[·(]/)[0]!.trim());
    return h(
      'article',
      { className: 'tile', style: themeVars(s.id) },
      h('div', { className: 'tile-top' }, h('span', { className: 'tile-glyph' }, svg(glyph(s.id, 30))), status),
      h('p', { className: 'tile-verb' }, s.verb),
      h('h3', { className: 'tile-name' }, s.name),
      h('div', { className: 'tile-actions' }, howTo, sample),
    );
  });

  const num = (n: string, label: string) => h('p', { className: 'sec-num' }, h('b', {}, n), label);

  app.replaceChildren(
    h(
      'section',
      { className: 'hero wrap' },
      h(
        'div',
        { className: 'hero-copy' },
        h('p', { className: 'pill' }, h('span', { className: 'pill-dot' }), 'A Ships Free project'),
        h('h1', {}, 'Your year in', h('br'), rotating, ',', h('br'), h('span', { className: 'h1-end' }, 'unwrapped.')),
        h(
          'p',
          { className: 'lede' },
          'Spotify makes you a Wrapped once a year. Every other app keeps the same kind of record on you, it just never shows you. Download your data, drop it here, and get it back as a story.',
        ),
        h('div', { className: 'cta' }, playSample, ownData),
        h('p', { className: 'fine' }, 'Free and open source. Runs in your browser, nothing gets uploaded.'),
      ),
      stage,
    ),
    ticker(),
    h(
      'section',
      { className: 'show wrap', id: 'how' },
      h(
        'header',
        { className: 'section-head reveal' },
        num('01', 'What’s inside'),
        h('h2', {}, 'Things your apps know', h('br'), 'and ', h('em', {}, 'never mention.')),
        h('p', { className: 'muted' }, 'Each app gets a short story, a page of charts and a card you can post. Look at one year or everything since you signed up.'),
      ),
      bento(),
    ),
    h(
      'section',
      { className: 'apps wrap', id: 'apps' },
      h(
        'header',
        { className: 'section-head' },
        num('02', 'Get your data'),
        h('h2', {}, 'Ask each app', h('br'), 'for a copy.'),
        h('p', { className: 'muted' }, 'They have to give it to you. Some send it in a minute, some take a few days, so it’s worth requesting them all now and coming back later.'),
      ),
      h('div', { className: 'tiles' }, tiles),
      h('header', { className: 'section-head step2' }, num('03', 'Unwrap it'), h('h2', {}, 'Then drop the', h('br'), 'files here.')),
      drop,
    ),
    h(
      'section',
      { className: 'privacy wrap reveal', id: 'privacy' },
      h('div', { className: 'privacy-mark', 'aria-hidden': 'true' }, svg('<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.6" fill="currentColor"/></svg>')),
      h(
        'div',
        {},
        num('04', 'Privacy'),
        h('h2', {}, 'Nothing leaves', h('br'), h('em', {}, 'this tab.')),
        h('p', { className: 'muted' }, 'Your export has your chats in it, so the whole thing runs in your browser. There’s no server, no account and no tracking.'),
        h(
          'ul',
          { className: 'checks' },
          [
            'Everything is counted on your own device.',
            'The page is locked down so it can’t send data anywhere.',
            'Nothing is saved. Close the tab and it’s gone.',
            'Load the page, turn off your Wi-Fi, and it still works.',
          ].map((t) => h('li', {}, t)),
        ),
      ),
      h('div', { className: 'privacy-stat', 'aria-hidden': 'true' }, h('span', { className: 'ps-n' }, '0'), h('span', { className: 'ps-l' }, 'bytes uploaded')),
    ),
    h(
      'section',
      { className: 'maker wrap reveal' },
      h('div', {}, num('05', 'Why this exists'), h('h2', {}, 'A note from', h('br'), 'the maker.')),
      h(
        'div',
        { className: 'maker-letter' },
        h('p', {}, 'I like Spotify Wrapped. I wanted the same thing for my group chats and my YouTube history, but every site that offered it wanted me to upload my files first. That felt wrong for a folder full of private messages.'),
        h('p', {}, 'So this one runs entirely on your device, and the code is open for anyone to check. If your export doesn’t work, or you want an app added, open an issue on GitHub and I’ll take a look.'),
        h('span', { className: 'note-sign' }, 'Ships Free'),
      ),
    ),
  );
  document.body.classList.add('on-landing');
  parallax(stage);
  revealOnScroll(app);
}

// ---------------------------------------------------------------------------- dashboard

function renderDashboard() {
  document.title = 'Your Unwrapped';
  const rerender = () => renderDashboard();
  const play = h('button', { className: 'btn primary big', type: 'button' }, svg('<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>'), 'Play my story');
  play.addEventListener('click', () => void playStory(storyFor(ordered().map((s) => s.id))));
  const card = h('button', { className: 'btn ghost big', type: 'button' }, 'Save my card');
  card.addEventListener('click', () => void saveCard('all'));

  const cards = sources.map((s, i) => {
    if (!loaded.has(s.id)) {
      const add = h('button', { className: 'btn on-dark small', type: 'button' }, `Add ${s.name}`);
      add.addEventListener('click', () => openGuide(s.id));
      return h('article', { className: 'dcard missing', style: themeVars(s.id) }, h('span', { className: 'tile-glyph' }, svg(glyph(s.id, 28))), h('p', { className: 'tile-verb' }, s.verb), h('h3', { className: 'tile-name' }, s.name), add);
    }
    const sum = summaryOf(s.id);
    const clock = sum.slides.find((sl) => sl.kind === 'clock');
    const open = h(
      'a',
      { className: 'dcard', href: `#/app/${s.id}`, style: `${themeVars(s.id)}--d:${i * 70}ms` },
      clock && clock.kind === 'clock' ? h('span', { className: 'dcard-clock', 'aria-hidden': 'true' }, clockSvg(clock.hours, 200, false)) : null,
      h('div', { className: 'tile-top' }, h('span', { className: 'tile-glyph' }, svg(glyph(s.id, 28))), loaded.get(s.id)!.sample ? h('span', { className: 'badge' }, 'sample') : null),
      h('p', { className: 'tile-verb' }, `${s.verb} · ${s.name}`),
      sum.empty ? h('p', { className: 'dcard-empty' }, `Nothing ${period === 'all' ? '' : `in ${period}`}`) : h('p', { className: 'dcard-value' }, sum.headline.value),
      sum.empty ? null : h('p', { className: 'dcard-label' }, sum.headline.label),
      h('span', { className: 'dcard-open' }, 'Open →'),
    );
    return open;
  });

  const clear = h('button', { className: 'link', type: 'button' }, 'Start over');
  clear.addEventListener('click', () => {
    loaded.clear();
    go('#/');
    toast('Cleared.');
  });
  const addMore = h('button', { className: 'link', type: 'button' }, 'Add more files');
  addMore.addEventListener('click', () => picker());

  app.replaceChildren(
    h(
      'section',
      { className: 'dash wrap' },
      h(
        'header',
        { className: 'dash-head' },
        h('div', {}, h('p', { className: 'eyebrow' }, 'Your Unwrapped'), h('h1', { className: 'dash-title' }, period === 'all' ? 'All of it.' : `${period}.`)),
        periodControl(rerender),
      ),
      h('div', { className: 'dash-cta' }, play, card),
      h('div', { className: 'dgrid' }, cards),
      h('p', { className: 'dash-foot muted' }, 'This only lives in this tab. ', addMore, ' · ', clear),
    ),
  );
}

// ---------------------------------------------------------------------------- detail

function renderDetail(id: SourceId) {
  const s = byId(id);
  const sum = summaryOf(id);
  document.title = `${s.name} · Unwrapped`;
  const rerender = () => renderDetail(id);
  const play = h('button', { className: 'btn primary', type: 'button' }, svg('<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>'), 'Play story');
  play.addEventListener('click', () => void playStory(storyFor([id])));
  const share = h('button', { className: 'btn on-dark', type: 'button' }, 'Save card');
  share.addEventListener('click', () => void saveCard(id));
  play.disabled = share.disabled = sum.empty;

  app.replaceChildren(
    h(
      'section',
      { className: 'detail', style: themeVars(id) },
      h(
        'header',
        { className: 'detail-hero' },
        h(
          'div',
          { className: 'wrap' },
          h('a', { className: 'back', href: '#/you' }, '← All apps'),
          h('div', { className: 'detail-top' }, h('span', { className: 'detail-glyph' }, svg(glyph(id, 44))), h('div', {}, h('p', { className: 'eyebrow' }, `${s.verb} · ${periodText()}`), h('h1', {}, s.name))),
          sum.empty
            ? h('p', { className: 'detail-empty' }, `No ${s.name} activity ${period === 'all' ? 'found' : `in ${period}`}. Try another year.`)
            : h('p', { className: 'detail-headline' }, h('span', { className: 'dh-value' }, sum.headline.value), h('span', { className: 'dh-label' }, sum.headline.label)),
          h('div', { className: 'detail-actions' }, play, share, periodControl(rerender)),
          loaded.get(id)!.sample ? h('p', { className: 'sample-note' }, 'This is sample data. ', (() => {
            const b = h('button', { className: 'link', type: 'button' }, `Use my own ${s.name} data`);
            b.addEventListener('click', () => openGuide(id));
            return b;
          })()) : null,
        ),
      ),
      sum.empty
        ? null
        : h(
            'div',
            { className: 'wrap detail-body' },
            h('dl', { className: 'stats' }, sum.stats.map((st) => h('div', { className: 'stat' }, h('dt', {}, st.label), h('dd', {}, st.value)))),
            h('div', { className: 'sections' }, sum.sections.map(renderSection)),
          ),
    ),
  );
}

// ---------------------------------------------------------------------------- boot

for (const a of document.querySelectorAll<HTMLAnchorElement>('.repo-link')) a.href = REPO;
$('.wordmark').addEventListener('click', (e) => {
  e.preventDefault();
  go(loaded.size ? '#/you' : '#/');
});
route();

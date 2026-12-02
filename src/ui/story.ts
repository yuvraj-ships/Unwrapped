import type { Slide, SourceId } from '../types.js';
import { clockSvg } from './charts.js';
import { countUp, h, reducedMotion, svg } from './dom.js';
import { glyph, themeVars, themes } from './themes.js';
import { confetti } from './fx.js';

export type StorySlide =
  | { theme: SourceId | 'all'; kind: 'cover'; title: string; sub: string }
  | { theme: SourceId; kind: 'app'; name: string; verb: string }
  | { theme: SourceId; slide: Slide }
  | { theme: 'all' | SourceId; kind: 'outro'; title: string; rows: { label: string; value: string; theme: SourceId }[]; onShare: () => Promise<void> };

const DURATION = 6500;

function slideBody(s: StorySlide): HTMLElement {
  if ('slide' in s) {
    const sl = s.slide;
    switch (sl.kind) {
      case 'big': {
        const value = h('span', { className: `st-value${sl.value.length > 9 ? ' long' : ''}${sl.value.length > 16 ? ' xlong' : ''}` }, sl.value);
        const el = h(
          'div',
          { className: 'st st-big' },
          h('p', { className: 'st-kicker' }, sl.kicker),
          value,
          sl.unit ? h('span', { className: 'st-unit' }, sl.unit) : null,
          h('p', { className: 'st-caption' }, sl.caption),
        );
        requestAnimationFrame(() => countUp(value, sl.value));
        return el;
      }
      case 'list':
        return h(
          'div',
          { className: 'st st-list' },
          h('p', { className: 'st-kicker' }, sl.kicker),
          h('h2', { className: 'st-title' }, sl.title),
          h(
            'ol',
            { className: 'st-items' },
            sl.items.map((it, i) =>
              h('li', { style: `--d:${300 + i * 140}ms` }, h('span', { className: 'st-n' }, String(i + 1)), h('span', { className: 'st-l' }, it.label.split(' — ')[0]!), it.display ? h('span', { className: 'st-v' }, it.display) : null),
            ),
          ),
        );
      case 'clock':
        return h('div', { className: 'st st-clock' }, h('p', { className: 'st-kicker' }, sl.kicker), h('h2', { className: 'st-title' }, sl.title), h('div', { className: 'st-clockwrap' }, clockSvg(sl.hours, 300)), h('p', { className: 'st-caption' }, sl.caption));
      case 'quote':
        return h('div', { className: 'st st-quote' }, h('p', { className: 'st-kicker' }, sl.kicker), h('blockquote', { className: `st-q${sl.text.length > 40 ? ' long' : ''}` }, sl.text), h('p', { className: 'st-caption' }, sl.caption));
    }
  }
  if (s.kind === 'cover') {
    return h(
      'div',
      { className: 'st st-cover' },
      h('p', { className: 'st-kicker' }, 'unwrapped'),
      h('h2', { className: 'st-cover-title' }, s.title),
      h('p', { className: 'st-caption' }, s.sub),
      h('p', { className: 'st-hint' }, 'Tap to continue →'),
    );
  }
  if (s.kind === 'app') {
    return h('div', { className: 'st st-app' }, h('span', { className: 'st-glyph' }, svg(glyph(s.theme, 120))), h('p', { className: 'st-kicker' }, s.name), h('h2', { className: 'st-verb' }, s.verb));
  }
  // outro
  const btn = h('button', { className: 'btn primary big', type: 'button' }, 'Save my card 📸');
  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    btn.disabled = true;
    btn.textContent = 'Making your card…';
    await s.onShare();
    btn.disabled = false;
    btn.textContent = 'Save my card 📸';
  });
  return h(
    'div',
    { className: 'st st-outro' },
    h('p', { className: 'st-kicker' }, 'that was'),
    h('h2', { className: 'st-title' }, s.title),
    h(
      'ul',
      { className: 'st-rows' },
      s.rows.map((r, i) => h('li', { style: `${themeVars(r.theme)}--d:${200 + i * 120}ms` }, h('span', { className: 'st-dot' }), h('span', { className: 'st-rl' }, r.label), h('span', { className: 'st-rv' }, r.value))),
    ),
    h('div', { className: 'st-actions' }, btn),
  );
}

/** Full-screen story, like the ones on Instagram. Returns when closed. */
export function playStory(slides: StorySlide[]): Promise<void> {
  return new Promise((resolve) => {
    let index = 0;
    let started = 0;
    let elapsedBefore = 0;
    let paused = false;
    let raf = 0;
    const lastFocus = document.activeElement as HTMLElement | null;

    const bars = slides.map(() => h('span', { className: 'sp-bar' }, h('span', { className: 'sp-fill' })));
    const stage = h('div', { className: 'story-stage', 'aria-live': 'polite' });
    const close = h('button', { className: 'story-close', type: 'button', 'aria-label': 'Close story' }, '×');
    const pauseBadge = h('span', { className: 'story-paused', 'aria-hidden': 'true' }, 'paused');
    const prevZone = h('button', { className: 'story-zone prev', type: 'button', 'aria-label': 'Previous' });
    const nextZone = h('button', { className: 'story-zone next', type: 'button', 'aria-label': 'Next' });
    const frame = h('div', { className: 'story-frame' }, h('div', { className: 'story-progress' }, bars), close, pauseBadge, stage, prevZone, nextZone);
    const root = h('div', { className: 'story', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Your Unwrapped story' }, h('div', { className: 'story-backdrop' }), frame);
    document.body.append(root);
    document.body.classList.add('no-scroll');

    const show = (i: number) => {
      index = Math.max(0, Math.min(slides.length - 1, i));
      const s = slides[index]!;
      frame.setAttribute('style', themeVars(s.theme));
      root.setAttribute('style', `--glow:${themes[s.theme].accent}`);
      const body = slideBody(s);
      stage.replaceChildren(body);
      if ('kind' in s && s.kind === 'outro') {
        const colors = [...new Set(s.rows.map((r) => themes[r.theme].accent))];
        setTimeout(() => confetti(colors.length ? colors : [themes[s.theme].accent]), 250);
      }
      bars.forEach((b, j) => b.classList.toggle('done', j < index));
      elapsedBefore = 0;
      started = performance.now();
    };

    const finish = () => {
      cancelAnimationFrame(raf);
      root.classList.add('closing');
      setTimeout(() => {
        root.remove();
        document.body.classList.remove('no-scroll');
        document.removeEventListener('keydown', onKey);
        lastFocus?.focus?.();
        resolve();
      }, reducedMotion() ? 0 : 220);
    };
    const next = () => (index < slides.length - 1 ? show(index + 1) : finish());
    const prev = () => show(index - 1);

    const tick = (now: number) => {
      const isLast = index === slides.length - 1;
      const elapsed = paused ? elapsedBefore : elapsedBefore + (now - started);
      const p = Math.min(1, elapsed / DURATION);
      (bars[index]!.firstElementChild as HTMLElement).style.transform = `scaleX(${p})`;
      if (!paused && p >= 1 && !isLast) next();
      raf = requestAnimationFrame(tick);
    };

    const setPaused = (v: boolean) => {
      if (v === paused) return;
      if (v) elapsedBefore += performance.now() - started;
      else started = performance.now();
      paused = v;
      root.classList.toggle('is-paused', v);
    };

    // Hold to pause, tap to move.
    let downAt = 0;
    for (const zone of [prevZone, nextZone]) {
      zone.addEventListener('pointerdown', () => {
        downAt = performance.now();
        setTimeout(() => downAt && performance.now() - downAt >= 240 && setPaused(true), 250);
      });
      zone.addEventListener('pointerup', () => {
        const held = performance.now() - downAt >= 240;
        downAt = 0;
        if (held) setPaused(false);
        else (zone === prevZone ? prev : next)();
      });
      zone.addEventListener('keydown', (e) => e.key === 'Enter' && e.preventDefault());
    }
    close.addEventListener('click', finish);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused(!paused);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', () => setPaused(document.hidden));

    show(0);
    close.focus();
    raf = requestAnimationFrame(tick);
  });
}

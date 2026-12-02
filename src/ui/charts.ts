import type { ListItem, Section } from '../types.js';
import { compact, hourName, WEEKDAYS } from '../lib/util.js';
import { esc, h, svg } from './dom.js';

/** Radial 24-hour "clock": one spoke per hour, length = activity. Uses the current theme accent. */
export function clockSvg(hours: number[], size = 300, label = true): SVGSVGElement {
  const max = Math.max(...hours, 1);
  const peak = hours.indexOf(max);
  const c = size / 2;
  const inner = size * 0.17;
  const outer = size * 0.46;
  const spokes = hours
    .map((v, h) => {
      const a = (h / 24) * Math.PI * 2 - Math.PI / 2;
      const len = inner + Math.max(0.04, v / max) * (outer - inner);
      const x1 = c + Math.cos(a) * inner;
      const y1 = c + Math.sin(a) * inner;
      const x2 = c + Math.cos(a) * len;
      const y2 = c + Math.sin(a) * len;
      return `<line class="spoke${h === peak ? ' peak' : ''}" style="--d:${h * 28}ms" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke-width="${(size * 0.032).toFixed(1)}"><title>${hourName(h)}: ${Math.round((v / (hours.reduce((a2, b) => a2 + b, 0) || 1)) * 100)}%</title></line>`;
    })
    .join('');
  const ticks = label
    ? [0, 6, 12, 18]
        .map((h) => {
          const a = (h / 24) * Math.PI * 2 - Math.PI / 2;
          const r = outer + size * 0.045;
          return `<text x="${(c + Math.cos(a) * r).toFixed(1)}" y="${(c + Math.sin(a) * r).toFixed(1)}" class="tick">${['12a', '6a', '12p', '6p'][h / 6]}</text>`;
        })
        .join('')
    : '';
  return svg(`<svg class="clock" viewBox="${-size * 0.06} ${-size * 0.06} ${size * 1.12} ${size * 1.12}" role="img" aria-label="Activity by hour of day, peak at ${hourName(peak)}">
    <circle cx="${c}" cy="${c}" r="${inner - size * 0.03}" class="clock-face"/>
    ${spokes}
    <text x="${c}" y="${c - size * 0.012}" class="clock-peak">${esc(hourName(peak))}</text>
    <text x="${c}" y="${c + size * 0.07}" class="clock-sub">peak</text>
    ${ticks}
  </svg>`);
}

export function rankedBars(items: ListItem[], opts: { compact?: boolean } = {}): HTMLElement {
  const max = Math.max(...items.map((i) => i.value), 1);
  return h(
    'ol',
    { className: `ranked${opts.compact ? ' compact' : ''}` },
    items.map((it, i) =>
      h(
        'li',
        { style: `--w:${Math.max(2, (it.value / max) * 100)}%;--d:${i * 60}ms` },
        h('span', { className: 'rank' }, String(i + 1)),
        h('span', { className: 'ranked-label' }, h('span', { className: 'ranked-name' }, it.label), it.sub ? h('span', { className: 'ranked-sub' }, it.sub) : null),
        h('span', { className: 'ranked-value' }, it.display),
        h('span', { className: 'ranked-bar', 'aria-hidden': 'true' }),
      ),
    ),
  );
}

function timeline(points: { label: string; value: number }[], unit: string): HTMLElement {
  const max = Math.max(...points.map((p) => p.value), 1);
  const every = Math.max(1, Math.ceil(points.length / 8));
  const peak = points.reduce((b, p, i) => (p.value > points[b]!.value ? i : b), 0);
  return h(
    'div',
    { className: 'timeline', role: 'img', 'aria-label': `${unit} per month, highest ${points[peak]?.label}` },
    h('span', { className: 'timeline-max mono' }, `${compact(max)} ${unit}`),
    h(
      'div',
      { className: 'timeline-bars' },
      points.map((p, i) =>
        h(
          'div',
          { className: `tcol${i === peak ? ' peak' : ''}`, tabIndex: 0, 'data-tip': `${p.label}: ${compact(p.value)} ${unit}`, style: `--d:${i * 18}ms` },
          h('span', { className: 'tbar', style: `height:${Math.max(1.5, (p.value / max) * 100)}%` }),
          i % every === 0 || i === points.length - 1 ? h('span', { className: 'tlabel mono' }, p.label) : null,
        ),
      ),
    ),
  );
}

function heatmapGrid(grid: number[][]): HTMLElement {
  const max = Math.max(...grid.flat(), 1);
  const cells: HTMLElement[] = [h('span'), ...Array.from({ length: 24 }, (_, hr) => h('span', { className: 'hm-hour mono' }, hr % 6 === 0 ? hourName(hr).replace(' ', '').toLowerCase() : ''))];
  grid.forEach((row, d) => {
    cells.push(h('span', { className: 'hm-day mono' }, WEEKDAYS[d]!));
    row.forEach((v, hr) => {
      const o = v ? 0.12 + 0.88 * (v / max) ** 0.8 : 0.04;
      cells.push(h('span', { className: 'hm-cell', style: `--o:${o.toFixed(2)}`, title: `${WEEKDAYS[d]} ${hourName(hr)}: ${v}` }));
    });
  });
  return h('div', { className: 'heatmap', role: 'img', 'aria-label': 'Activity by day of week and hour' }, cells);
}

export function renderSection(s: Section): HTMLElement {
  const head = h('header', { className: 'sec-head' }, h('h3', {}, s.title), s.note ? h('span', { className: 'sec-note' }, s.note) : null);
  let body: HTMLElement | SVGSVGElement;
  switch (s.kind) {
    case 'bars':
      body = s.items.length ? rankedBars(s.items) : h('p', { className: 'muted' }, 'Nothing here yet.');
      break;
    case 'timeline':
      body = timeline(s.points, s.unit);
      break;
    case 'heatmap':
      body = heatmapGrid(s.grid);
      break;
    case 'clock':
      body = h('div', { className: 'clock-wrap' }, clockSvg(s.hours, 300));
      break;
    case 'chips':
      body = h('ul', { className: 'chips' }, s.items.map((c) => h('li', {}, c)));
      break;
  }
  const wide = s.kind === 'timeline' || s.kind === 'heatmap' || s.kind === 'chips';
  return h('section', { className: `sec sec-${s.kind}${wide ? ' wide' : ''}` }, head, body);
}

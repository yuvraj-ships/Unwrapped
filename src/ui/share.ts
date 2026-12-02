import type { Stat } from '../types.js';
import { themes } from './themes.js';

const DISPLAY = '"Archivo Variable", "Arial Narrow", sans-serif';
const BODY = '"Instrument Sans Variable", Arial, sans-serif';
const MONO = '"IBM Plex Mono", monospace';

export interface CardRow {
  label: string;
  value: string;
  /** Accent colour for this row (all-apps card uses each app's colour). */
  color?: string;
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, weight: number, family: string): number {
  let s = size;
  for (;;) {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth || s <= 28) return s;
    s -= 4;
  }
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/** Draw a 1080×1920 story card on a canvas, entirely on this device. */
export async function renderCard(opts: { theme: keyof typeof themes; kicker: string; title: string; rows: CardRow[] }): Promise<Blob> {
  await Promise.all([
    document.fonts.load(`800 120px ${DISPLAY}`),
    document.fonts.load(`500 40px ${BODY}`),
    document.fonts.load(`500 30px ${MONO}`),
  ]).catch(() => undefined);

  const W = 1080;
  const H = 1920;
  const t = themes[opts.theme];
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  // Condensed poster type, like the page (ignored by browsers that don't support it).
  (ctx as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'condensed';

  // Background: base + two soft glows.
  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, W, H);
  const glow = (x: number, y: number, r: number, color: string, alpha: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  };
  glow(W * 0.85, H * 0.12, 900, t.accent, 0.28);
  glow(W * 0.05, H * 0.95, 1000, t.bg2, 0.9);

  // Big decorative ring, like a record / clock.
  ctx.strokeStyle = t.accent;
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 60;
  ctx.beginPath();
  ctx.arc(W * 0.92, H * 0.2, 330, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const pad = 96;
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = t.accent;
  ctx.font = `500 34px ${MONO}`;
  ctx.fillText(opts.kicker.toUpperCase(), pad, 230);

  ctx.fillStyle = t.ink;
  const titleLines = opts.title.split('\n');
  let y = 330;
  for (const line of titleLines) {
    const s = fit(ctx, line, W - pad * 2, 132, 800, DISPLAY);
    ctx.font = `800 ${s}px ${DISPLAY}`;
    y += s * 0.98;
    ctx.fillText(line, pad, y);
  }

  // Hero number: the first row, huge, when it is a short value like "406".
  const rows = [...opts.rows];
  const hero = rows[0] && rows[0].value.length <= 7 && !rows[0].color ? rows.shift()! : undefined;
  if (hero) {
    y += 90;
    const size = fit(ctx, hero.value, W - pad * 2, 330, 800, DISPLAY);
    ctx.font = `800 ${size}px ${DISPLAY}`;
    ctx.fillStyle = t.accent;
    y += size * 0.78;
    ctx.fillText(hero.value, pad - 8, y);
    ctx.fillStyle = t.ink;
    ctx.font = `700 54px ${DISPLAY}`;
    y += 74;
    ctx.fillText(hero.label, pad, y);
  }

  // The other rows share the space down to the footer, evenly.
  const top = y + 110;
  const bottom = H - 260;
  const step = rows.length ? Math.min(260, (bottom - top) / rows.length) : 0;
  rows.forEach((row, i) => {
    const ry = top + i * step;
    ctx.fillStyle = row.color ?? t.accent;
    ctx.fillRect(pad, ry - 22, 16, 16);
    ctx.fillStyle = t.ink;
    ctx.globalAlpha = 0.7;
    ctx.font = `500 32px ${MONO}`;
    ctx.fillText(row.label.toUpperCase(), pad + 36, ry - 6);
    ctx.globalAlpha = 1;
    const size = fit(ctx, row.value, W - pad * 2, 96, 800, DISPLAY);
    ctx.font = `800 ${size}px ${DISPLAY}`;
    ctx.fillStyle = row.color ?? t.ink;
    ctx.fillText(ellipsize(ctx, row.value, W - pad * 2), pad, ry + 26 + size * 0.86);
  });

  // Footer.
  ctx.fillStyle = t.ink;
  ctx.globalAlpha = 0.85;
  ctx.font = `800 46px ${DISPLAY}`;
  ctx.fillText('unwrapped', pad, H - 150);
  ctx.globalAlpha = 0.6;
  ctx.font = `500 30px ${BODY}`;
  ctx.fillText('Made on my phone. Nothing was uploaded.', pad, H - 100);
  ctx.globalAlpha = 1;

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create image'))), 'image/png'));
}

/** Share with the native sheet on phones; download everywhere else. */
export async function shareOrDownload(blob: Blob, filename: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ files: [file], title: 'My Unwrapped' });
      return 'shared';
    } catch {
      // user cancelled → fall through to download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}

export const rowsFromStats = (stats: Stat[]): CardRow[] => stats.map((s) => ({ label: s.label, value: s.value }));

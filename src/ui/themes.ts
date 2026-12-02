import type { SourceId } from '../types.js';

/** Our own poster palettes — deliberately not any app's brand colours. */
export interface Theme {
  bg: string;
  bg2: string;
  ink: string;
  accent: string;
  /** Text colour on top of the accent. */
  onAccent: string;
  glyph: string;
}

export const themes: Record<SourceId | 'all', Theme> = {
  spotify: { bg: '#1c1036', bg2: '#2c1a52', ink: '#f3efff', accent: '#c9ff3b', onAccent: '#1c1036', glyph: 'wave' },
  youtube: { bg: '#2a0c0c', bg2: '#45140f', ink: '#fff1ea', accent: '#ff5d3a', onAccent: '#2a0c0c', glyph: 'play' },
  whatsapp: { bg: '#052e28', bg2: '#0a4a40', ink: '#eafff8', accent: '#5ff2c4', onAccent: '#052e28', glyph: 'bubble' },
  instagram: { bg: '#320a22', bg2: '#521338', ink: '#fff0f8', accent: '#ff86cf', onAccent: '#320a22', glyph: 'square' },
  netflix: { bg: '#15141d', bg2: '#25222f', ink: '#fff7e8', accent: '#ffb52e', onAccent: '#15141d', glyph: 'screen' },
  all: { bg: '#0d0c12', bg2: '#1b1924', ink: '#f6f3ee', accent: '#ff6a3d', onAccent: '#0d0c12', glyph: 'boat' },
};

export function themeVars(id: keyof typeof themes): string {
  const t = themes[id];
  return `--bg:${t.bg};--bg2:${t.bg2};--ink:${t.ink};--accent:${t.accent};--on-accent:${t.onAccent};`;
}

/** Simple geometric marks per app (our own, not logos). */
export function glyph(id: keyof typeof themes, size = 28): string {
  const s = `width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;
  switch (themes[id].glyph) {
    case 'wave':
      return `<svg ${s}><path d="M4 16v0M9 11v10M14 6v20M19 10v12M24 13v6M28 16v0"/></svg>`;
    case 'play':
      return `<svg ${s}><rect x="3" y="7" width="26" height="18" rx="6"/><path d="M14 12.5v7l6-3.5z" fill="currentColor"/></svg>`;
    case 'bubble':
      return `<svg ${s}><path d="M6 25l1.6-5A10 10 0 1 1 12 24.3z"/><path d="M12 15h8M12 19h5"/></svg>`;
    case 'square':
      return `<svg ${s}><rect x="5" y="5" width="22" height="22" rx="7"/><circle cx="16" cy="16" r="5"/><circle cx="22.5" cy="9.5" r="1" fill="currentColor"/></svg>`;
    case 'screen':
      return `<svg ${s}><rect x="4" y="6" width="24" height="16" rx="3"/><path d="M11 27h10M16 22v5"/></svg>`;
    default:
      return `<svg ${s}><path d="M6 20h20l-3 6H9z"/><path d="M16 5v15M16 6l8 11h-8"/></svg>`;
  }
}

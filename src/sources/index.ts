import type { Source, SourceId } from '../types.js';
import { whatsapp } from './whatsapp.js';
import { spotify } from './spotify.js';
import { youtube } from './youtube.js';
import { instagram } from './instagram.js';
import { netflix } from './netflix.js';

/**
 * Every supported app. To add one, write a module with the same shape (see CONTRIBUTING.md)
 * and add it here — the UI picks it up automatically.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const sources: Source<any>[] = [spotify, youtube, whatsapp, instagram, netflix];

export const byId = (id: SourceId) => sources.find((s) => s.id === id)!;

export const wantedByAny = (path: string) => sources.some((s) => s.wants(path));

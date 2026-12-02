export type SourceId = 'whatsapp' | 'spotify' | 'youtube' | 'instagram' | 'netflix';

/** A file from the user's export, read lazily. `path` is the path inside the ZIP or folder. */
export interface InputFile {
  path: string;
  name: string;
  size: number;
  text(): Promise<string>;
}

/** 'all' = all time, otherwise a calendar year. */
export type Period = number | 'all';

export interface ListItem {
  label: string;
  value: number;
  /** Text shown for the value, e.g. "42 h". */
  display: string;
  sub?: string;
}

// ---- Story slides (the Wrapped-style experience) ----

export type Slide =
  | { kind: 'big'; kicker: string; value: string; unit?: string; caption: string }
  | { kind: 'list'; kicker: string; title: string; items: ListItem[] }
  | { kind: 'clock'; kicker: string; title: string; hours: number[]; caption: string }
  | { kind: 'quote'; kicker: string; text: string; caption: string };

// ---- Detail page sections ----

export type Section =
  | { kind: 'bars'; title: string; note?: string; items: ListItem[] }
  | { kind: 'timeline'; title: string; note?: string; unit: string; points: { label: string; value: number }[] }
  | { kind: 'heatmap'; title: string; note?: string; grid: number[][] }
  | { kind: 'clock'; title: string; note?: string; hours: number[] }
  | { kind: 'chips'; title: string; note?: string; items: string[] };

export interface Stat {
  label: string;
  value: string;
  sub?: string;
}

export interface Summary {
  /** The one number shown on the dashboard card. */
  headline: Stat;
  stats: Stat[];
  slides: Slide[];
  sections: Section[];
  /** Short facts for the shareable card. */
  share: Stat[];
  /** True if there is nothing in the selected period. */
  empty: boolean;
}

export interface Guide {
  /** How long the export usually takes to arrive. */
  wait: string;
  steps: string[];
  /** Which file(s) to drop. */
  drop: string;
  tip?: string;
}

export interface Source<D> {
  id: SourceId;
  name: string;
  /** "Listening", "Watching"… used as the section title. */
  verb: string;
  /** Does this source need this file? Used to keep ZIP extraction small. */
  wants(path: string): boolean;
  parse(files: InputFile[]): Promise<D | null>;
  years(data: D): number[];
  summarize(data: D, period: Period): Summary;
  guide: Guide;
}

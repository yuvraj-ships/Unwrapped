# Contributing to Unwrapped

Thanks for helping! The most useful contributions are **new apps** and **fixes for export formats** that changed.

## ⚠️ Never share a real export

Exports contain private messages and history — yours and your friends'. Don't attach them to issues or PRs,
not even "cleaned" ones. Describe the file names and structure with made-up values instead.

## Add a new app

Each app is one file in `src/sources/` that implements the `Source` interface from `src/types.ts`:

```ts
export const myapp: Source<MyData> = {
  id: 'myapp',
  name: 'My App',
  verb: 'Snapping',                       // the big word on its story slide
  wants: (path) => /my_history\.json$/i.test(path),   // which files to unpack from a ZIP
  parse: async (files) => { /* → your data, or null */ },
  years: (data) => yearsOf(data.events.map((e) => e.t)),
  summarize: (data, period) => ({ headline, stats, slides, sections, share, empty }),
  guide: { wait: 'Instant', steps: ['…'], drop: '…' },
};
```

Then:

1. Add the id to `SourceId` in `src/types.ts` and the module to `src/sources/index.ts`.
2. Add a colour theme in `src/ui/themes.ts` (our own palette — never the app's brand colours or logo).
3. Add a sample export generator in `src/demo/generate.ts` (fictional people and content only).
4. Add parser tests in `test/sources.test.ts` with small made-up snippets of the real format.

The UI (dashboard, detail page, story, share card) picks the new app up automatically.

### Tips

- Use `inPeriod(t, period)` so the year switcher works.
- Keep slides short: a big number, a top-5 list, a clock, or a quote. The first three slides of each app are used in the combined story.
- Exports change often: match files by name anywhere in the ZIP, and treat every field as optional.

## Development

```bash
npm install
npm run dev
npm test
npm run typecheck
```

Be kind. Keep everything running in the browser — no servers, no network requests.

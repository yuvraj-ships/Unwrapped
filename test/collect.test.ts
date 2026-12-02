import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { collect } from '../src/ingest/collect.js';
import { wantedByAny, byId } from '../src/sources/index.js';
import { demoFiles } from '../src/demo/generate.js';

describe('collect: streaming ZIP extraction', () => {
  it('keeps only the files an app needs and skips everything else', async () => {
    const spotifyFile = demoFiles.spotify()[0]!;
    const zip = zipSync({
      'my_spotify_data/Spotify Extended Streaming History/Streaming_History_Audio_2025-2026_0.json': strToU8(await spotifyFile.text()),
      'my_spotify_data/Spotify Extended Streaming History/ReadMeFirst.pdf': new Uint8Array(1000),
      'photos/IMG_0001.jpg': new Uint8Array(2_000_000), // big unrelated file
    });
    const file = new File([zip], 'my_spotify_data.zip', { type: 'application/zip' });
    const progress: number[] = [];
    const files = await collect([{ file, path: file.name }], wantedByAny, (_n, f) => progress.push(f));

    expect(files.map((f) => f.name)).toEqual(['Streaming_History_Audio_2025-2026_0.json']);
    expect(progress.at(-1)).toBeCloseTo(1, 1);
    const data = await byId('spotify').parse(files);
    expect(data!.plays.length).toBeGreaterThan(1000);
  });

  it('keeps the ZIP name, which is where WhatsApp stores the chat name', async () => {
    const zip = zipSync({ '_chat.txt': strToU8('01/02/2026, 10:00 - Mom: Hi\n01/02/2026, 10:01 - Me: Hello') });
    const file = new File([zip], 'WhatsApp Chat with Mom.zip');
    const files = await collect([{ file, path: file.name }], wantedByAny);
    const data = await byId('whatsapp').parse(files);
    expect(data!.chats[0]!.name).toBe('Mom');
  });
});

import { Unzip, UnzipInflate, UnzipPassThrough } from 'fflate';
import type { InputFile } from '../types.js';
import { basename } from '../lib/util.js';

const MAX_ENTRY = 400 * 1024 * 1024; // skip single files bigger than this (videos, photos…)

const utf8 = new TextDecoder('utf-8');

function memoryFile(path: string, bytes: Uint8Array): InputFile {
  return { path, name: basename(path), size: bytes.byteLength, text: async () => utf8.decode(bytes) };
}

function diskFile(file: File, path = file.name): InputFile {
  return { path, name: file.name, size: file.size, text: () => file.text() };
}

/**
 * Stream a ZIP and keep only the entries some source wants.
 * Streaming matters: a Google Takeout ZIP can be several GB because of photos and videos.
 */
export async function unzipWanted(file: File, wants: (path: string) => boolean, onProgress?: (fraction: number) => void): Promise<InputFile[]> {
  const out: InputFile[] = [];
  const pending: Promise<void>[] = [];
  let failure: unknown;

  const uz = new Unzip();
  uz.register(UnzipInflate);
  uz.register(UnzipPassThrough);
  uz.onfile = (entry) => {
    if (entry.name.endsWith('/') || !wants(entry.name)) return;
    if (entry.originalSize !== undefined && entry.originalSize > MAX_ENTRY) return;
    pending.push(
      new Promise<void>((resolve) => {
        const chunks: Uint8Array[] = [];
        let size = 0;
        entry.ondata = (err, data, final) => {
          if (err) {
            failure = err;
            resolve();
            return;
          }
          chunks.push(data);
          size += data.length;
          if (final) {
            const all = new Uint8Array(size);
            let at = 0;
            for (const c of chunks) {
              all.set(c, at);
              at += c.length;
            }
            out.push(memoryFile(entry.name, all));
            resolve();
          }
        };
        entry.start();
      }),
    );
  };

  const reader = file.stream().getReader();
  let read = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) {
      uz.push(new Uint8Array(0), true);
      break;
    }
    read += value.length;
    uz.push(value, false);
    onProgress?.(read / file.size);
  }
  await Promise.all(pending);
  if (failure && !out.length) throw failure;
  // Nested ZIPs (WhatsApp sometimes, re-zipped exports): open them too.
  return out;
}

/** Walk a dropped folder (Chrome/Edge/Firefox/Safari support webkitGetAsEntry). */
async function walk(entry: FileSystemEntry, prefix = ''): Promise<{ file: File; path: string }[]> {
  if (entry.isFile) {
    const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
    return [{ file, path: prefix + entry.name }];
  }
  const dir = (entry as FileSystemDirectoryEntry).createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((res, rej) => dir.readEntries(res, rej));
    if (!batch.length) break;
    all.push(...batch);
  }
  const nested = await Promise.all(all.map((e) => walk(e, `${prefix}${entry.name}/`)));
  return nested.flat();
}

export async function filesFromDrop(dt: DataTransfer): Promise<{ file: File; path: string }[]> {
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => !!e);
  if (entries.length) return (await Promise.all(entries.map((e) => walk(e)))).flat();
  return [...dt.files].map((file) => ({ file, path: file.name }));
}

export function filesFromInput(list: FileList | null): { file: File; path: string }[] {
  return [...(list ?? [])].map((file) => ({ file, path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name }));
}

/** Turn whatever the user dropped (ZIPs, folders, single files) into the files sources care about. */
export async function collect(
  items: { file: File; path: string }[],
  wants: (path: string) => boolean,
  onProgress?: (label: string, fraction: number) => void,
): Promise<InputFile[]> {
  const out: InputFile[] = [];
  for (const { file, path } of items) {
    if (/\.zip$/i.test(file.name)) {
      const inner = await unzipWanted(file, (p) => wants(`${file.name}/${p}`) || wants(p), (f) => onProgress?.(file.name, f));
      // Keep the ZIP's name in the path: WhatsApp puts the chat name only in the ZIP name.
      out.push(...inner.map((f) => ({ ...f, path: `${file.name}/${f.path}` })));
    } else if (wants(path)) {
      out.push(diskFile(file, path));
    }
  }
  return out;
}

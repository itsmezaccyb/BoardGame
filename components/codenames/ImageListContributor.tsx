'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ThemeIconButton } from '@/lib/codenames/theme';

interface ListInfo {
  name: string;
  folder: string;
  canAdd: boolean;
}
interface ListImage {
  id: string;
  image_path: string;
}
type Status = 'waiting' | 'shrinking' | 'uploading' | 'done' | 'failed';
interface QueueItem {
  key: string;
  file: File;
  preview: string;
  status: Status;
  error?: string;
}

const MAX_EDGE = 1280; // plenty for a card on a TV, and small enough to upload fast
const PARALLEL_UPLOADS = 3;
const mineKey = (folder: string) => `codenames:my-images:${folder}`;

function readMine(folder: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(mineKey(folder)) || '[]');
  } catch {
    return [];
  }
}

function rememberMine(folder: string, id: string) {
  try {
    localStorage.setItem(mineKey(folder), JSON.stringify([...readMine(folder), id]));
  } catch {
    /* can't remember it; they just won't get a delete button for it */
  }
}

/**
 * Phone photos are often 3–10 MB. Shrink them to a JPEG no bigger than
 * MAX_EDGE on the longest side before uploading. GIFs keep their animation,
 * and anything the browser can't decode (e.g. HEIC outside Safari) is sent
 * as-is for the server to convert.
 */
async function shrink(file: File): Promise<File> {
  if (file.type === 'image/gif') return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) return file;
    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], name, { type: 'image/jpeg', lastModified: file.lastModified });
  } catch {
    return file;
  }
}

export function ImageListContributor() {
  const folder = useSearchParams().get('list') || '';
  const [list, setList] = useState<ListInfo | null>(null);
  const [images, setImages] = useState<ListImage[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [mine, setMine] = useState<string[]>([]);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const running = useRef(0);

  const load = useCallback(async () => {
    if (!folder) return;
    try {
      const res = await fetch(`/api/codenames/image-list?folder=${encodeURIComponent(folder)}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load the list');
      setList(json.list);
      setImages(json.images);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load the list');
    }
  }, [folder]);

  // Load now, then every few seconds so everyone sees each other's pictures arrive
  useEffect(() => {
    load();
    setMine(readMine(folder));
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [folder, load]);

  const update = (key: string, patch: Partial<QueueItem>) =>
    setQueue((q) => q.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const uploadOne = useCallback(
    async (item: QueueItem) => {
      try {
        update(item.key, { status: 'shrinking', error: undefined });
        const file = await shrink(item.file);
        update(item.key, { status: 'uploading' });
        const form = new FormData();
        form.append('files', file);
        form.append('mode', 'existing');
        form.append('groupId', folder);
        const res = await fetch('/api/codenames/upload-images', { method: 'POST', body: form });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.uploadedCount) {
          throw new Error(res.status === 413 ? 'Picture too big' : json.error || "Couldn't save this picture");
        }
        for (const img of json.images || []) {
          rememberMine(folder, img.id);
          setMine((m) => [...m, img.id]);
          setImages((list) => (list.some((x) => x.id === img.id) ? list : [img, ...list]));
        }
        update(item.key, { status: 'done' });
      } catch (e) {
        update(item.key, { status: 'failed', error: e instanceof Error ? e.message : 'Upload failed' });
      }
    },
    [folder],
  );

  // Work through the queue a few at a time
  useEffect(() => {
    const waiting = queue.filter((q) => q.status === 'waiting');
    const free = PARALLEL_UPLOADS - running.current;
    for (const item of waiting.slice(0, Math.max(0, free))) {
      running.current++;
      update(item.key, { status: 'shrinking' });
      uploadOne(item).finally(() => {
        running.current--;
        setQueue((q) => [...q]); // nudge the queue to start the next one
      });
    }
  }, [queue, uploadOne]);

  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const items = Array.from(files)
      .filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name))
      .map((file) => ({
        key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        preview: URL.createObjectURL(file),
        status: 'waiting' as Status,
      }));
    setQueue((q) => [...q, ...items]);
    if (inputRef.current) inputRef.current.value = '';
  };

  const retryFailed = () => setQueue((q) => q.map((item) => (item.status === 'failed' ? { ...item, status: 'waiting' } : item)));
  const clearFinished = () =>
    setQueue((q) => {
      q.filter((i) => i.status === 'done').forEach((i) => URL.revokeObjectURL(i.preview));
      return q.filter((i) => i.status !== 'done');
    });

  const removeImage = async (id: string) => {
    if (!confirm('Remove this picture from the list?')) return;
    const res = await fetch(`/api/codenames/manage-images?listId=${encodeURIComponent(folder)}&imageId=${id}`, { method: 'DELETE' });
    if (res.ok) setImages((list) => list.filter((img) => img.id !== id));
    else alert("Couldn't remove that picture");
  };

  const share = async () => {
    const url = window.location.href;
    const title = `Add pictures to "${list?.name ?? 'our list'}"`;
    try {
      if (navigator.share) {
        await navigator.share({ title, text: `${title} for Codenames`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNote('Link copied!');
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return; // closed the share sheet
      setShareNote(url);
    }
    setTimeout(() => setShareNote(null), 4000);
  };

  const active = queue.filter((q) => q.status !== 'done');
  const done = queue.length - active.length;
  const failed = queue.filter((q) => q.status === 'failed').length;
  const busy = queue.some((q) => q.status === 'waiting' || q.status === 'shrinking' || q.status === 'uploading');

  // Warn before leaving mid-upload
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  if (!folder || (loadError && !list)) {
    return (
      <main className="h-dvh w-full flex flex-col items-center justify-center gap-4 px-6 text-center bg-[#fafafa] dark:bg-gray-950">
        <p className="text-xl text-gray-800 dark:text-gray-100">{folder ? loadError : 'This link is missing its picture list.'}</p>
        <Link href="/codenames" className="text-blue-600 dark:text-blue-400 font-semibold underline">
          Go to Codenames
        </Link>
      </main>
    );
  }

  return (
    <main className="h-dvh w-full overflow-y-auto bg-[#fafafa] dark:bg-gray-950">
      <div className="mx-auto max-w-2xl px-4 pt-5 pb-36">
        <div className="flex items-center justify-between mb-4">
          <Link href="/codenames" className="text-sm text-gray-500 dark:text-gray-400">
            ← Codenames
          </Link>
          <ThemeIconButton />
        </div>

        <p className="text-sm font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">Codenames picture list</p>
        <h1 className="text-3xl font-extrabold text-gray-900 dark:text-gray-100 break-words">{list?.name ?? 'Loading…'}</h1>
        <p className="text-gray-600 dark:text-gray-300 mt-1">
          {images.length} picture{images.length === 1 ? '' : 's'}
          {list?.canAdd && ' · add as many as you like from your phone'}
        </p>

        {list && !list.canAdd && (
          <p className="mt-4 rounded-xl bg-yellow-50 dark:bg-yellow-950/40 border border-yellow-200 dark:border-yellow-800 p-3 text-yellow-800 dark:text-yellow-200">
            This is one of the built-in lists, so pictures can&rsquo;t be added to it. Make your own list under Manage Lists.
          </p>
        )}

        {active.length > 0 && (
          <section className="mt-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="font-semibold text-gray-900 dark:text-gray-100">
                {busy ? `Uploading… ${done} of ${queue.length} done` : `${done} added, ${failed} didn't upload`}
              </p>
              {!busy && failed > 0 && (
                <button onClick={retryFailed} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-semibold">
                  Try again
                </button>
              )}
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
              {active.map((item) => (
                <div key={item.key} className="relative aspect-square rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-700">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.preview} alt="" className="w-full h-full object-cover" onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} />
                  <div
                    className={`absolute inset-0 flex items-center justify-center text-xs font-bold text-white text-center px-1 ${
                      item.status === 'failed' ? 'bg-red-600/80' : 'bg-black/45'
                    }`}
                    title={item.error}
                  >
                    {item.status === 'failed' ? item.error ?? 'Failed' : item.status === 'waiting' ? 'Waiting' : (
                      <span className="inline-block h-5 w-5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {done > 0 && !busy && failed === 0 && (
          <div className="mt-6 rounded-2xl bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800 p-4 flex items-center justify-between gap-3">
            <p className="text-green-800 dark:text-green-200 font-semibold">
              ✓ Added {done} picture{done === 1 ? '' : 's'}. Thanks!
            </p>
            <button onClick={clearFinished} className="text-sm text-green-800 dark:text-green-200 underline">
              OK
            </button>
          </div>
        )}

        <section className="mt-6">
          {images.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-gray-300 dark:border-gray-600 p-10 text-center text-gray-500 dark:text-gray-400">
              No pictures yet. Be the first!
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {images.map((img) => (
                <div key={img.id} className="relative aspect-square rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.image_path} alt="" loading="lazy" className="w-full h-full object-cover" />
                  {mine.includes(img.id) && (
                    <button
                      onClick={() => removeImage(img.id)}
                      aria-label="Remove my picture"
                      className="absolute top-1 right-1 h-7 w-7 rounded-full bg-black/60 text-white text-sm font-bold"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {mine.length > 0 && <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">You can remove pictures you added with the ✕.</p>}
        </section>
      </div>

      {list?.canAdd && (
        <div className="fixed inset-x-0 bottom-0 z-20 bg-white/90 dark:bg-gray-900/90 backdrop-blur border-t border-gray-200 dark:border-gray-700 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-2xl flex gap-3">
            <input ref={inputRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
            <button
              onClick={() => inputRef.current?.click()}
              className="flex-1 py-4 rounded-2xl bg-blue-600 text-white font-bold text-lg active:bg-blue-700"
            >
              📷 Add photos
            </button>
            <button onClick={share} className="px-5 py-4 rounded-2xl bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100 font-bold text-lg">
              Share
            </button>
          </div>
          {shareNote && <p className="mx-auto max-w-2xl text-center text-sm text-gray-600 dark:text-gray-300 mt-2 break-all">{shareNote}</p>}
        </div>
      )}
    </main>
  );
}

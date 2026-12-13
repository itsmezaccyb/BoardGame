'use client';

import { useEffect, useState } from 'react';

/** Link that opens Upload Images with this list already picked, for friends to add pictures from their phones. */
export function ShareListLink({ folder, name }: { folder: string; name: string }) {
  const [url, setUrl] = useState('');
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => setUrl(`${window.location.origin}/codenames?upload=${encodeURIComponent(folder)}`), [folder]);

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: `Add pictures to "${name}"`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setNote('Link copied!');
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setNote('Copy the link above');
    }
    setTimeout(() => setNote(null), 3000);
  };

  return (
    <div className="mb-4 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 p-4">
      <p className="font-semibold text-blue-800 dark:text-blue-200">Let friends add pictures from their phones</p>
      <p className="text-sm text-blue-800/80 dark:text-blue-200/80 mb-3">
        Send this link. They can pick lots of photos at once and they&rsquo;ll show up in this list.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
          className="flex-1 min-w-0 px-3 py-2 rounded-md border border-blue-200 dark:border-blue-800 bg-white dark:bg-gray-800 text-sm text-gray-800 dark:text-gray-100 font-mono"
        />
        <button onClick={share} className="px-4 py-2 rounded-md bg-blue-600 text-white font-semibold hover:bg-blue-700">
          {note ?? 'Share link'}
        </button>
        <a href={url} target="_blank" rel="noreferrer" className="px-4 py-2 rounded-md bg-white dark:bg-gray-800 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-semibold text-center">
          Open
        </a>
      </div>
    </div>
  );
}

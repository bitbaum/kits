'use client';
import { useEffect, useState } from 'react';

/**
 * Words to send to somebody (an invitation link), with a button that puts
 * them on the clipboard and, where the phone has a share sheet, one that
 * opens it. The text itself is selectable, so it works without JavaScript.
 */
export function CopyLink({
  text,
  words,
}: {
  text: string;
  words: { copy: string; copied: string; share: string };
}) {
  const [done, setDone] = useState(false);
  const [canShare, setCanShare] = useState(false);
  // After mount, so the server's markup and the first client render agree.
  useEffect(() => setCanShare(typeof navigator.share === 'function'), []);
  return (
    <div className="adk-copy">
      <p className="adk-quote adk-user">{text}</p>
      <div className="adk-row">
        <button
          type="button"
          className="adk-button"
          onClick={() =>
            void navigator.clipboard.writeText(text).then(
              () => setDone(true),
              () => undefined,
            )
          }
        >
          <span aria-live="polite">{done ? words.copied : words.copy}</span>
        </button>
        {canShare && (
          <button
            type="button"
            className="adk-button"
            onClick={() => void navigator.share({ text }).catch(() => undefined)}
          >
            {words.share}
          </button>
        )}
      </div>
    </div>
  );
}

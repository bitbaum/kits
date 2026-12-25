"use client";
import { useRef, useState } from "react";
import { initialsFor } from "../identity.js";
import { DEFAULT_AUTH_LABELS, type AuthLabels } from "./labels.js";
import {
  PICTURE_MAX_CHARS,
  PICTURE_SIDE,
  acceptablePicture,
} from "./picture.js";
import { unbroken } from "./unbroken.js";

/**
 * The middle square of a picture, small. Drawing it again also leaves behind
 * what a camera writes into a file (where it was taken, with what).
 */
export async function smallSquare(file: Blob): Promise<string> {
  const source = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const side = Math.min(source.width, source.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = PICTURE_SIDE;
    const pen = canvas.getContext("2d");
    if (!pen || !side) throw new Error("no picture");
    pen.imageSmoothingQuality = "high";
    pen.drawImage(
      source,
      (source.width - side) / 2,
      (source.height - side) / 2,
      side,
      side,
      0,
      0,
      PICTURE_SIDE,
      PICTURE_SIDE,
    );
    // A browser that cannot write WebP answers with a PNG many times larger.
    const webp = canvas.toDataURL("image/webp", 0.86);
    const out = webp.startsWith("data:image/webp")
      ? webp
      : canvas.toDataURL("image/jpeg", 0.86);
    if (out.length > PICTURE_MAX_CHARS || !acceptablePicture(out))
      throw new Error("too large");
    return out;
  } finally {
    source.close();
  }
}

/** The person's picture, or their initials, and the way to change it. */
export function PictureField({
  image,
  name,
  labels = DEFAULT_AUTH_LABELS,
  classes: c,
  onChange,
}: {
  image: string | null;
  name: string;
  labels?: AuthLabels;
  classes: {
    buttonQuiet: string;
    textAction: string;
    hint: string;
    error: string;
  };
  /** Keeps it (or takes it away, with null). Resolves to a sentence when that failed. */
  onChange: (image: string | null) => Promise<string | null>;
}) {
  const words = { ...DEFAULT_AUTH_LABELS.picture!, ...labels.picture };
  const file = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState(image);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function keep(next: string | null) {
    const before = shown;
    setShown(next);
    const problem = await onChange(next).catch(() => labels.errors.generic);
    if (problem) {
      setShown(before);
      setError(problem);
    }
  }

  async function chosen(picked: File | undefined) {
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      await keep(await smallSquare(picked));
    } catch {
      setError(words.unreadable);
    }
    setBusy(false);
  }

  return (
    <div className="acct-auth-picture">
      <span className="acct-auth-picture-face" aria-hidden="true">
        {shown ? (
          <img src={shown} alt="" width={72} height={72} />
        ) : (
          initialsFor({ name }) || (
            <svg viewBox="0 0 24 24" width="34" height="34">
              <path
                d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.5 8a7.5 7.5 0 0 1 15 0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          )
        )}
      </span>
      <div className="acct-auth-picture-actions">
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          aria-label={words.choose}
          onChange={(event) => {
            const picked = event.target.files?.[0];
            event.target.value = "";
            void chosen(picked);
          }}
        />
        <button
          type="button"
          className={c.buttonQuiet}
          disabled={busy}
          onClick={() => file.current?.click()}
        >
          {unbroken(shown ? words.change : words.choose)}
        </button>
        {shown && (
          <button
            type="button"
            className="acct-auth-row-action"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              await keep(null);
              setBusy(false);
            }}
          >
            {unbroken(words.remove)}
          </button>
        )}
        {error && (
          <p role="alert" className={c.error}>
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

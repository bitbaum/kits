/**
 * What a music file says of itself: its title, who made it, how fast it is, its
 * key, and its picture. For MP3, M4A, FLAC, Ogg, Opus, WAV and AIFF.
 *
 * It reads only what it needs, a few kilobytes and the picture, so a folder of a
 * thousand files has its names in seconds:
 *
 *   const said = await readTags(file.size, (from, to) =>
 *     file.slice(from, to).arrayBuffer().then((b) => new Uint8Array(b)));
 *   const title = said.title ?? nameOfFile(file.name).title;
 *
 * Whatever a file has in it, nothing is thrown: what cannot be read is left out.
 */
export type Tags = {
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  /** Beats a minute and the key, as somebody or some program wrote them there. */
  bpm?: number;
  key?: string;
  picture?: { type: string; bytes: Uint8Array };
};
/** Gives the bytes `from` to `to` of a file, the last one not included. */
export type ReadBytes = (from: number, to: number) => Promise<Uint8Array>;

const at = (b: Uint8Array, p: number) => b[p] ?? 0;
const big = (b: Uint8Array, p: number, n = 4) => {
  let v = 0;
  for (let k = 0; k < n; k++) v = v * 256 + at(b, p + k);
  return v;
};
const little = (b: Uint8Array, p: number) =>
  at(b, p) + at(b, p + 1) * 256 + at(b, p + 2) * 65536 + at(b, p + 3) * 16777216;
/** Seven bits of each byte: so that nothing in a name looks like the beginning of music. */
const sevens = (b: Uint8Array, p: number) =>
  [0, 1, 2, 3].reduce((v, k) => v * 128 + (at(b, p + k) & 127), 0);
const letters = (b: Uint8Array, p: number, n: number) =>
  String.fromCharCode(...b.subarray(p, p + n));

// ---- words
const strict = new TextDecoder("utf-8", { fatal: true });
/**
 * Words in one byte a letter, of which nobody says in which alphabet. They are
 * UTF-8 where they can be; Cyrillic where most letters would be accented ones
 * otherwise, as in many an old Russian file; and western where not.
 */
function plain(b: Uint8Array): string {
  try {
    return strict.decode(b);
  } catch {
    let high = 0;
    let low = 0;
    for (const x of b) {
      if (x >= 0xc0) high++;
      else if ((x | 32) >= 97 && (x | 32) <= 122) low++;
    }
    const name = high > 2 && high > 1.5 * low ? "windows-1251" : "windows-1252";
    return new TextDecoder(name).decode(b);
  }
}
/** Words as an ID3 frame has them: the first byte says how they are written. */
function wordsOf(how: number, b: Uint8Array): string {
  if (how === 0) return plain(b);
  if (how === 3) return new TextDecoder().decode(b);
  const turned = how === 2 || (at(b, 0) === 0xfe && at(b, 1) === 0xff);
  return new TextDecoder(turned ? "utf-16be" : "utf-16le").decode(b);
}
/** Several names stand one after the other, with an empty letter between. */
const names = (s: string) => {
  const all = s.split("\0").map((x) => x.trim());
  return [...new Set(all.filter(Boolean))].join(", ");
};

/** Puts what was read where it belongs; the first that says something counts. */
function note(out: Tags, what: string, words: string) {
  const s = names(words);
  if (!s) return;
  const what2 = what.toLowerCase();
  if (what2 === "bpm") {
    const n = parseFloat(s.replace(",", "."));
    if (n >= 30 && n <= 400) out.bpm ??= n;
  } else if (what2 === "genre") {
    // "(17)Rock" and "17" are numbers from a list of the nineties
    const g = s.replace(/^(\(\d+\))+/, "").trim();
    if (g && !/^\d+$/.test(g)) out.genre ??= g;
  } else if (what2 === "title" || what2 === "artist" || what2 === "album" || what2 === "key") {
    out[what2] ??= s;
  }
}
/** A picture by how it begins: what stands beside it about its kind is often wrong. */
function picture(out: Tags, bytes: Uint8Array, front = true) {
  const type =
    big(bytes, 0, 3) === 0xffd8ff
      ? "image/jpeg"
      : big(bytes, 0) === 0x89504e47
        ? "image/png"
        : letters(bytes, 0, 4) === "GIF8"
          ? "image/gif"
          : letters(bytes, 8, 4) === "WEBP"
            ? "image/webp"
            : null;
  if (type && (front || !out.picture)) out.picture = { type, bytes };
}

// ---- MP3: frames with a name of three or four letters, before the music
const FRAMES: Record<string, string> = {
  TIT2: "title",
  TT2: "title",
  TPE1: "artist",
  TP1: "artist",
  TALB: "album",
  TAL: "album",
  TCON: "genre",
  TCO: "genre",
  TBPM: "bpm",
  TBP: "bpm",
  TKEY: "key",
  TKE: "key",
};
/** Takes out the zeros that were put in so that nothing looks like the beginning of music. */
function without(b: Uint8Array): Uint8Array {
  const out = new Uint8Array(b.length);
  let n = 0;
  for (let k = 0; k < b.length; k++) {
    out[n++] = at(b, k);
    if (at(b, k) === 0xff && at(b, k + 1) === 0) k++;
  }
  return out.subarray(0, n);
}
function id3(b: Uint8Array): Tags {
  const out: Tags = {};
  const version = at(b, 3);
  const flags = at(b, 5);
  const d = version < 4 && flags & 0x80 ? without(b.subarray(10)) : b.subarray(10);
  const [n, head] = version === 2 ? [3, 6] : [4, 10];
  let p = flags & 0x40 ? (version === 4 ? sevens(d, 0) : version === 3 ? 4 + big(d, 0) : 0) : 0;
  const begins = (q: number) => q >= d.length || !at(d, q) || /^[A-Z0-9]+$/.test(letters(d, q, n));
  while (p + head <= d.length && at(d, p)) {
    const id = letters(d, p, n);
    let long = big(d, p + n, version === 2 ? 3 : 4);
    // some programs write the length of the newest kind as in the one before
    if (version === 4 && begins(p + head + sevens(d, p + 4))) long = sevens(d, p + 4);
    const how = version === 2 ? 0 : at(d, p + 9);
    let part = d.subarray(p + head, p + head + long);
    p += head + long;
    if (version === 4) {
      if (how & 0x0c) continue; // packed, or locked
      part = part.subarray((how & 0x40 ? 1 : 0) + (how & 1 ? 4 : 0));
      if (how & 2) part = without(part);
    } else if (version === 3 && how & 0xc0) continue;
    const what = FRAMES[id];
    if (what) {
      const words = wordsOf(at(part, 0), part.subarray(1));
      // only the newest kind has several names in one frame; in the others nothing after an empty letter is meant
      note(out, what, version === 4 ? words : (words.split("\0")[0] as string));
    } else if (id === "APIC" || id === "PIC") {
      // how its words are written, its kind, what it shows, a few words, and then the picture
      let q = 1;
      if (id === "PIC") q += 3;
      else while (q < part.length && at(part, q)) q++;
      if (id === "APIC") q++;
      const front = at(part, q++) === 3;
      const wide = at(part, 0) === 1 || at(part, 0) === 2;
      while (q < part.length && (at(part, q) || (wide && at(part, q + 1)))) q += wide ? 2 : 1;
      picture(out, part.slice(q + (wide ? 2 : 1)), front);
    }
  }
  return out;
}
/** The last 128 bytes of an old MP3. */
function oldTag(b: Uint8Array): Tags {
  const out: Tags = {};
  if (letters(b, 0, 3) !== "TAG") return out;
  ["title", "artist", "album"].forEach((what, k) => {
    const words = plain(b.subarray(3 + 30 * k, 33 + 30 * k));
    note(out, what, words.split("\0")[0] as string);
  });
  return out;
}

// ---- FLAC, Ogg and Opus: lines like "ARTIST=Somebody"
const LINES: Record<string, string> = {
  TITLE: "title",
  ARTIST: "artist",
  ALBUM: "album",
  GENRE: "genre",
  BPM: "bpm",
  TEMPO: "bpm",
  TBPM: "bpm",
  INITIALKEY: "key",
  TKEY: "key",
  KEY: "key",
};
function flacPicture(out: Tags, b: Uint8Array) {
  const kind = 8 + big(b, 4);
  const about = kind + 4 + big(b, kind) + 16;
  picture(out, b.slice(about + 4, about + 4 + big(b, about)), big(b, 0) === 3);
}
function lines(b: Uint8Array): Tags {
  const out: Tags = {};
  const all = new Map<string, string[]>();
  let p = 4 + little(b, 0);
  const many = little(b, p);
  p += 4;
  for (let k = 0; k < many && p + 4 <= b.length; k++) {
    const long = little(b, p);
    const line = new TextDecoder().decode(b.subarray(p + 4, p + 4 + long));
    p += 4 + long;
    const is = line.indexOf("=");
    const name = line.slice(0, is).toUpperCase();
    all.set(name, [...(all.get(name) ?? []), line.slice(is + 1)]);
  }
  for (const [name, said] of all) {
    const what = LINES[name];
    if (what) note(out, what, said.join("\0"));
  }
  const cover = all.get("METADATA_BLOCK_PICTURE")?.[0];
  if (cover)
    flacPicture(
      out,
      Uint8Array.from(atob(cover), (c) => c.charCodeAt(0)),
    );
  return out;
}
async function flac(read: ReadBytes, from: number): Promise<Tags> {
  const out: Tags = {};
  for (let p = from + 4, last = 0; !last;) {
    const h = await read(p, p + 4);
    if (h.length < 4) break;
    last = at(h, 0) & 128;
    const kind = at(h, 0) & 127;
    const long = big(h, 1, 3);
    if (kind === 4) Object.assign(out, lines(await read(p + 4, p + 4 + long)));
    if (kind === 6) flacPicture(out, await read(p + 4, p + 4 + long));
    p += 4 + long;
  }
  return out;
}
/** The second packet of such a stream has the lines; a big picture in them goes over many pages. */
function ogg(b: Uint8Array): Tags {
  const parts: Uint8Array[] = [];
  let packet = 0;
  for (let p = 0; packet < 2 && letters(b, p, 4) === "OggS";) {
    const many = at(b, p + 26);
    let q = p + 27 + many;
    for (let k = 0; k < many; k++) {
      const long = at(b, p + 27 + k);
      if (packet === 1) parts.push(b.subarray(q, q + long));
      q += long;
      if (long < 255) packet++;
    }
    p = q;
  }
  const all = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
  let n = 0;
  for (const x of parts) {
    all.set(x, n);
    n += x.length;
  }
  if (letters(all, 0, 8) === "OpusTags") return lines(all.subarray(8));
  return letters(all, 1, 6) === "vorbis" ? lines(all.subarray(7)) : {};
}

// ---- M4A: boxes in boxes
const BOXES: Record<string, string> = {
  "\u00a9nam": "title",
  "\u00a9ART": "artist",
  "\u00a9alb": "album",
  "\u00a9gen": "genre",
  tmpo: "bpm",
};
/** The boxes in a stretch of such a file, each with its name and what is in it. */
function* boxes(b: Uint8Array): Generator<[string, Uint8Array]> {
  for (let p = 0; p + 8 <= b.length;) {
    const long = big(b, p);
    if (long < 8) return;
    yield [letters(b, p + 4, 4), b.subarray(p + 8, p + long)];
    p += long;
  }
}
const box = (b: Uint8Array | undefined, name: string) => {
  if (b) for (const [n, inside] of boxes(b)) if (n === name) return inside;
  return undefined;
};
async function m4a(size: number, read: ReadBytes): Promise<Tags> {
  const out: Tags = {};
  for (let p = 0; p + 8 <= size;) {
    const h = await read(p, p + 16);
    const far = big(h, 0) === 1;
    const long = far ? big(h, 8, 8) : big(h, 0) || size - p;
    if (long < 8) break;
    if (letters(h, 4, 4) !== "moov") {
      p += long;
      continue;
    }
    const about = box(box(await read(p + (far ? 16 : 8), p + long), "udta"), "meta");
    if (!about) break;
    // most have four empty bytes there, some have not
    for (const [name, item] of boxes(
      box(letters(about, 4, 4) === "hdlr" ? about : about.subarray(4), "ilst") ??
        about.subarray(0, 0),
    )) {
      const data = box(item, "data")?.subarray(8);
      if (!data) continue;
      const own = name === "----" ? plain(box(item, "name")?.subarray(4) ?? data) : "";
      const what = BOXES[name] ?? LINES[own.toUpperCase()];
      if (name === "tmpo") note(out, "bpm", String(big(data, 0, data.length)));
      else if (what) note(out, what, new TextDecoder().decode(data));
      else if (name === "covr") picture(out, data.slice());
    }
    break;
  }
  return out;
}

// ---- WAV and AIFF: pieces one after the other
const PIECES: Record<string, string> = {
  INAM: "title",
  IART: "artist",
  IPRD: "album",
  IGNR: "genre",
  NAME: "title",
  AUTH: "artist",
};
async function pieces(size: number, read: ReadBytes, turned: boolean): Promise<Tags> {
  const out: Tags = {};
  const long = (b: Uint8Array, p: number) => (turned ? big(b, p) : little(b, p));
  for (let p = 12; p + 8 <= size;) {
    const h = await read(p, p + 12);
    const [name, n] = [letters(h, 0, 4), long(h, 4)];
    const all = () => read(p + 8, p + 8 + n);
    if (/^id3 $/i.test(name)) Object.assign(out, id3(await all()));
    else if (turned && PIECES[name]) note(out, PIECES[name] as string, plain(await all()));
    else if (name === "LIST" && letters(h, 8, 4) === "INFO") {
      const b = await all();
      for (let q = 4; q + 8 <= b.length;) {
        const what = PIECES[letters(b, q, 4)];
        const m = long(b, q + 4);
        if (what) note(out, what, plain(b.subarray(q + 8, q + 8 + m)));
        q += 8 + m + (m & 1);
      }
    }
    p += 8 + n + (n & 1);
  }
  return out;
}

/** What a file says of itself. `size` is how many bytes it has, `read` gives some of them. */
export async function readTags(size: number, read: ReadBytes): Promise<Tags> {
  const some: ReadBytes = async (from, to) =>
    from < size && to > from ? read(from, Math.min(size, to)) : new Uint8Array(0);
  try {
    const b = await some(0, 16);
    const first = letters(b, 0, 4);
    if (first === "fLaC") return await flac(some, 0);
    if (first === "OggS") return ogg(await some(0, 1 << 21));
    if (first === "RIFF" || first === "FORM") return await pieces(size, some, first === "FORM");
    if (letters(b, 4, 4) === "ftyp") return await m4a(size, some);
    let out: Tags = {};
    if (first.startsWith("ID3")) {
      const long = 10 + sevens(b, 6);
      out = id3(await some(0, long));
      if (letters(await some(long, long + 4), 0, 4) === "fLaC")
        out = { ...(await flac(some, long)), ...out };
    }
    return out.title ? out : { ...oldTag(await some(size - 128, size)), ...out };
  } catch {
    return {};
  }
}

/**
 * A name for a file that says nothing of itself. "03 - Somebody - Their Song.mp3"
 * is Their Song by Somebody, and the number is where it stood on a record.
 */
export function nameOfFile(name: string): { title: string; artist?: string } {
  const bare = name.replace(/^.*[/\\]/, "").replace(/\.[a-z0-9]{2,4}$/i, "");
  // "03-some_body-their_song-label": how such files are named where records are passed on
  const passed = /^\d{2,3}-([^-]+)-([^-]+)(?:-[^-]+)?$/.exec(bare);
  if (passed && bare.includes("_"))
    return {
      title: (passed[2] as string).replaceAll("_", " ").trim(),
      artist: (passed[1] as string).replaceAll("_", " ").trim(),
    };
  const s = bare
    .replaceAll("_", " ")
    .replace(/\s+/g, " ")
    .trim()
    // a number that is counted, not one that is meant: "99 Luftballons" keeps it
    .replace(
      /^(?:\d{1,2}-\d{2}|0\d{1,2}|\d{1,3}(?=[.)]|\s[-–—]\s))[.)]?\s*(?:[-–—]\s+)?(?=.*\p{L})/u,
      "",
    );
  const [artist, ...rest] = s.split(/\s+[-–—]\s+/);
  return rest.length ? { title: rest.join(" - "), artist: artist as string } : { title: s || bare };
}

/**
 * An MP3 that is heard before all of it is there, from anywhere in it.
 *
 * A browser decodes a file as a whole: all four minutes have to come over the
 * network before their first second is heard. But an MP3 is a row of small
 * frames, 26 ms each, and a stretch of them can be decoded like a file of its
 * own. Two things have to be right for that, and they are what this file knows.
 *
 * A frame leans on bytes of the ones before it, so a few more are decoded and
 * thrown away. And it has to be known to the sample which part of the
 * recording came out, or two parts do not join and a beat comes early: so the
 * file is read once, where it lies, and a map of it (about a kilobyte) says at
 * which byte every 49th or 50th frame begins.
 *
 *   const map = mapMp3(bytes);                          // once; keep packMp3(map)
 *   const cut = cutMp3(map, ctx.sampleRate, from, to);  // samples, as the context counts them
 *   // fetch the bytes cut.bytes[0] to cut.bytes[1] - 1, a range request
 *   const sound = await ctx.decodeAudioData(mp3Of(map, cut, bytes));
 *   sound.getChannelData(0).subarray(cut.skip, cut.skip + to - from);
 *
 * What comes out is what the whole file has there, sample for sample, at 44.1
 * and at 48 kHz. Plain arrays, so it runs in a page, a worker and a test.
 */

/**
 * Frames between two marks: so many are a whole number of samples wherever they
 * are played, at 44.1, 22.05 or 48 kHz, so that two stretches meet exactly.
 */
const stepOf = (rate: number) => (rate % 11025 ? 50 : 49);
/** So far into a file a program looks for its first frame. */
const FAR = 65536;
/** A frame may lean on up to nine frames before it, and one more overlaps with it. */
const LEANS = 12;
/** What a decoder of MP3 is late by, in samples, beyond what the encoder says of itself. */
const DECODER = 529;
/** A change of the sample rate looks so many samples to both sides. */
const NEAR = 64;

export type Mp3Map = {
  /** Samples a second. */
  rate: number;
  channels: 1 | 2;
  /** All bytes of the file. Where the server says another number, this map is of another file. */
  size: number;
  /** How many frames there are, and samples in each. */
  frames: number;
  each: number;
  /** Silent samples the encoder put before the music and after it; null where the file does not say. */
  gap: [before: number, after: number] | null;
  /** The four bytes a frame begins with, as a number. */
  head: number;
  /** The byte at which every 49th frame begins (every 50th at 48 and 32 kHz), and the one after the last frame. */
  at: number[];
};
export type Mp3Cut = {
  /** The bytes of the file it takes, the last one not included. */
  bytes: [from: number, to: number];
  /** The frames in them. */
  frames: number;
  /** So many samples of what is decoded come before the first one asked for. */
  skip: number;
};

const KBPS = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
} as const;
const RATES = [44100, 48000, 32000];

/** What the four bytes at the beginning of a frame say, or null where no frame of an MP3 begins. */
function frameOf(head: number) {
  const version = (head >>> 19) & 3; // 3 is MPEG 1, 2 is MPEG 2, 0 is 2.5
  if (head >>> 21 !== 0x7ff || version === 1 || ((head >>> 17) & 3) !== 1) return null;
  const kbps = KBPS[version === 3 ? 1 : 2][(head >>> 12) & 15];
  const base = RATES[(head >>> 10) & 3];
  if (!kbps || !base) return null;
  const rate = base / (version === 3 ? 1 : version === 2 ? 2 : 4);
  const each = version === 3 ? 1152 : 576;
  const channels: 1 | 2 = ((head >>> 6) & 3) === 3 ? 1 : 2;
  return {
    rate,
    each,
    channels,
    bytes: Math.floor((each * 125 * kbps) / rate) + ((head >>> 9) & 1),
    // where the first frame says how all of it was encoded: after what belongs to the frame itself
    tag: 4 + (version === 3 ? (channels === 1 ? 17 : 32) : channels === 1 ? 9 : 17),
  };
}
const word = (b: Uint8Array, at: number) =>
  (((b[at] ?? 0) << 24) | ((b[at + 1] ?? 0) << 16) | ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0)) >>>
  0;
const letters = (b: Uint8Array, at: number, n: number) =>
  String.fromCharCode(...b.subarray(at, at + n));

/** Where, from `p` to `z`, a frame begins after which two more of its kind follow; -1 where none does. */
function nextFrame(b: Uint8Array, p: number, z: number): number {
  for (z = Math.min(z, b.length); p < z; p++) {
    if (b[p] !== 255) continue;
    const first = frameOf(word(b, p));
    let f = first;
    let q = p;
    for (let k = 0; f && k < 2; k++) {
      q += f.bytes;
      f = frameOf(word(b, q));
      if (f?.rate !== first?.rate || f?.each !== first?.each) f = null;
    }
    if (f) return p;
  }
  return -1;
}

/** Reads a whole MP3 once. Null where it is none, or has something in it that is no frame: that one has to be decoded as a whole. */
export function mapMp3(b: Uint8Array): Mp3Map | null {
  let p = 0;
  // names and pictures may stand before it, more than once, and then nothing for a while
  while (letters(b, p, 3) === "ID3") {
    const long = [6, 7, 8, 9].reduce((n, k) => n * 128 + ((b[p + k] ?? 0) & 127), 0);
    p += 10 + long + ((b[p + 5] ?? 0) & 16 ? 10 : 0);
  }
  p = nextFrame(b, p, p + FAR);
  const first = p < 0 ? null : frameOf(word(b, p));
  if (!first) return null;
  let head = word(b, p);
  let gap: Mp3Map["gap"] = null;
  const kind = letters(b, p + first.tag, 4);
  if (kind === "Xing" || kind === "Info") {
    // four fields that are there or not, and then who encoded it
    const has = word(b, p + first.tag + 4);
    const said = p + first.tag + 8 + (has & 1) * 4 + (has & 2) * 2 + (has & 4) * 25 + (has & 8) / 2;
    if (/^(LAME|Lavf|Lavc)/.test(letters(b, said, 4))) {
      const n = word(b, said + 20) & 0xffffff;
      gap = [n >>> 12, n & 4095];
    }
    p += first.bytes; // it says something, and sounds of nothing
    head = word(b, p);
  } else if (letters(b, p + 36, 4) === "VBRI") p += first.bytes; // so does the first one of another old encoder
  const step = stepOf(first.rate);
  const at: number[] = [];
  let frames = 0;
  for (; p < b.length; frames++) {
    const f = frameOf(word(b, p));
    if (!f) {
      // the name of the piece may stand after it, or something that means nothing
      if (nextFrame(b, p, b.length) < 0) break;
      return null;
    }
    if (f.rate !== first.rate || f.channels !== first.channels) return null;
    if (p + f.bytes > b.length) break; // the last one was cut off
    if (frames % step === 0) at.push(p);
    p += f.bytes;
  }
  if (!frames) return null;
  at.push(p);
  const { rate, channels, each } = first;
  return { rate, channels, size: b.length, frames, each, gap, head, at };
}

/** How long it is once the silence of the encoder is off, in seconds. */
export const mp3Seconds = (m: Mp3Map): number =>
  (m.frames * m.each - (m.gap ? m.gap[0] + m.gap[1] : 0)) / m.rate;

/** A map as one short line, to be kept beside the recording. */
export function packMp3(m: Mp3Map): string {
  const steps = m.at.map((x, i) => (x - (m.at[i - 1] ?? 0)).toString(36));
  const { rate, size, frames, head, gap } = m;
  return [rate, size, frames, head.toString(16), gap?.join("+") ?? "-", ...steps].join(" ");
}
export function unpackMp3(line: string): Mp3Map | null {
  const [rate, size, frames, head, gap, ...steps] = line.split(" ");
  const f = frameOf(parseInt(head ?? "", 16) >>> 0);
  if (!f || f.rate !== Number(rate) || steps.length < 2) return null;
  let last = 0;
  const at = steps.map((x) => (last += parseInt(x, 36)));
  const [before, after] = (gap ?? "-").split("+").map(Number);
  return {
    rate: f.rate,
    channels: f.channels,
    size: Number(size),
    frames: Number(frames),
    each: f.each,
    gap: after === undefined ? null : [before as number, after],
    head: parseInt(head as string, 16) >>> 0,
    at,
  };
}

/** What of the file has to be there to hear the samples `from` to `to`, counted at `rate` from the beginning of the music. */
export function cutMp3(m: Mp3Map, rate: number, from: number, to: number): Mp3Cut {
  const { each, at } = m;
  const step = stepOf(m.rate);
  const last = at.length - 1;
  // some decoders take the silence before the music off, others leave it: enough for both
  const late = m.gap ? m.gap[0] + DECODER : 0;
  const begins = Math.floor(((from * m.rate) / rate - NEAR) / each) - LEANS;
  const ends = Math.ceil(((to * m.rate) / rate + late + NEAR) / each) + 1;
  const a = Math.min(last - 1, Math.max(0, Math.floor(begins / step)));
  const z = Math.min(last, Math.max(a + 1, Math.ceil(ends / step)));
  return {
    bytes: [at[a] as number, at[z] as number],
    frames: Math.min(z * step, m.frames) - a * step,
    skip: from - Math.round((a * step * each * rate) / m.rate),
  };
}

/** The sum at the end of the first frame that says the rest of it is as it was written. */
function sumOf(b: Uint8Array): number {
  let sum = 0;
  for (const x of b) {
    sum ^= x;
    for (let k = 0; k < 8; k++) sum = sum & 1 ? (sum >>> 1) ^ 0xa001 : sum >>> 1;
  }
  return sum;
}

/**
 * Those bytes as a file of its own, for `decodeAudioData`. It begins with a
 * frame that says the same of itself as the first one of the whole file, so
 * that a decoder takes as much off its beginning as it would there.
 */
export function mp3Of(m: Mp3Map, cut: Mp3Cut, bytes: Uint8Array): ArrayBuffer {
  const old = (m.head >>> 19) & 3;
  // 64 kbit/s, no sum, nothing added: just long enough for what it has to say
  const head = ((m.head & 0xffff0dff) | 0x10000 | ((old === 3 ? 5 : 8) << 12)) >>> 0;
  const { bytes: long, tag } = frameOf(head) as NonNullable<ReturnType<typeof frameOf>>;
  const lead = m.gap ? long : 0;
  const out = new Uint8Array(lead + bytes.length);
  if (m.gap) {
    const v = new DataView(out.buffer);
    const say = (text: string, at: number) => {
      for (let k = 0; k < text.length; k++) out[at + k] = text.charCodeAt(k);
    };
    v.setUint32(0, head);
    say("Xing", tag);
    v.setUint32(tag + 4, 15);
    v.setUint32(tag + 8, cut.frames);
    v.setUint32(tag + 12, out.length);
    for (let k = 0; k < 100; k++) out[tag + 16 + k] = Math.floor(k * 2.56);
    say("LAME3.100", tag + 120);
    // as much silence before it as in the whole file, and none after it
    v.setUint32(tag + 140, m.gap[0] << 12);
    v.setUint32(tag + 148, out.length);
    v.setUint16(tag + 154, sumOf(out.subarray(0, tag + 154)));
  }
  out.set(bytes, lead);
  return out.buffer;
}

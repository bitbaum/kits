import { test } from "node:test";
import assert from "node:assert/strict";
import { nameOfFile, readTags, seeded, type Tags } from "@bitbaum/soundkit";

/** Files made by hand, byte by byte, as the programs that write them make them. */
const bytes = (...parts: (string | number | number[] | Uint8Array)[]): Uint8Array =>
  Uint8Array.from(
    parts.flatMap((p) =>
      typeof p === "string"
        ? [...p].map((c) => c.charCodeAt(0))
        : typeof p === "number"
          ? [p]
          : [...p],
    ),
  );
const big = (n: number, long = 4) =>
  Array.from({ length: long }, (_, k) => Math.floor(n / 256 ** (long - 1 - k)) & 255);
const little = (n: number) => big(n).reverse();
const sevens = (n: number) => [21, 14, 7, 0].map((by) => (n >> by) & 127);
const utf8 = (s: string) => new TextEncoder().encode(s);
const utf16 = (s: string) => [
  0xff,
  0xfe,
  ...[...s].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]),
];
const JPEG = bytes([0xff, 0xd8, 0xff, 0xe0], "a picture", [0, 1, 2, 255, 0, 3]);

/** Reads it in pieces, as from a disk, and counts what it reads. */
async function tagsOf(file: Uint8Array) {
  let read = 0;
  const tags = await readTags(file.length, async (from, to) => {
    assert.ok(from >= 0 && to <= file.length && from < to, "within the file");
    read += to - from;
    return file.slice(from, to);
  });
  return { tags, read };
}
const words = ({ picture, ...rest }: Tags) => {
  if (picture) assert.deepEqual([picture.type, [...picture.bytes]], ["image/jpeg", [...JPEG]]);
  return { ...rest, ...(picture && { picture: true }) };
};

const frame3 = (id: string, ...what: Parameters<typeof bytes>) => {
  const b = bytes(...what);
  return bytes(id, big(b.length), 0, 0, b);
};
const id3 = (version: number, flags: number, ...frames: Uint8Array[]) => {
  const b = bytes(...frames, new Array(40).fill(0));
  return bytes("ID3", version, 0, flags, sevens(b.length), b);
};
const MUSIC = new Uint8Array(3000).fill(7);

test("an MP3 says what it is called, in every way of writing that there is", async () => {
  const file = bytes(
    id3(
      3,
      0,
      frame3("TIT2", 1, utf16("Größe 東京")),
      frame3("TPE1", 0, "Bj", 0xf6, "rk\0what a program forgot there"),
      frame3("TALB", 0, [0xc0, 0xeb, 0xfc, 0xe1, 0xee, 0xec]), // Альбом, as it was written in Russia
      frame3("TCON", 0, "(18)Techno"),
      frame3("TBPM", 0, "127,5"),
      frame3("TKEY", 0, "F#m"),
      frame3("APIC", 1, "image/png\0", 3, utf16("the cover"), 0, 0, JPEG),
    ),
    MUSIC,
  );
  const { tags, read } = await tagsOf(file);
  assert.deepEqual(words(tags), {
    title: "Größe 東京",
    artist: "Björk",
    album: "Альбом",
    genre: "Techno",
    bpm: 127.5,
    key: "F#m",
    picture: true,
  });
  assert.ok(read < 700, "and the music is not read for it");
});

test("the newest kind: several names, long pictures, and lengths written in two ways", async () => {
  const long = bytes(JPEG, new Array(300).fill(9));
  const frame4 = (id: string, how: number, b: Uint8Array, size = sevens(b.length)) =>
    bytes(id, size, 0, how, b);
  const inside = bytes(0, "image/jpeg\0", 3, 0, long);
  for (const size of [sevens(inside.length), big(inside.length)]) {
    const { tags } = await tagsOf(
      bytes(
        id3(
          4,
          0,
          frame4("APIC", 0, inside, size),
          frame4("TPE1", 0, bytes(3, utf8("Über\0Unter\0Über"))),
          frame4("TIT2", 2, bytes(0, "a", 0xff, 0, 0xe4, "b")), // zeros put in, so that nothing looks like music
        ),
        MUSIC,
      ),
    );
    assert.equal(tags.artist, "Über, Unter");
    assert.equal(tags.title, "aÿäb");
    assert.deepEqual([...(tags.picture?.bytes ?? [])], [...long]);
  }
});

test("older ones: three letters, and the last 128 bytes", async () => {
  const f2 = (id: string, ...what: Parameters<typeof bytes>) => {
    const b = bytes(...what);
    return bytes(id, big(b.length, 3), b);
  };
  const two = bytes(
    id3(2, 0, f2("TT2", 0, "Old"), f2("TP1", 0, "Older"), f2("PIC", 0, "JPG", 3, "x\0", JPEG)),
    MUSIC,
  );
  assert.deepEqual(words((await tagsOf(two)).tags), {
    title: "Old",
    artist: "Older",
    picture: true,
  });
  const field = (s: string, n = 30) => bytes(s, new Array(n - s.length).fill(0));
  const one = bytes(
    MUSIC,
    "TAG",
    field("The Oldest"),
    field("Nobody\0x"),
    field(""),
    field("", 35),
  );
  assert.deepEqual((await tagsOf(one)).tags, { title: "The Oldest", artist: "Nobody" });
});

test("an M4A, whose words may stand behind all of its music", async () => {
  const box = (name: string, ...what: Parameters<typeof bytes>) => {
    const b = bytes(...what);
    return bytes(big(b.length + 8), name, b);
  };
  const said = (name: string, kind: number, what: string | number[] | Uint8Array) =>
    box(name, box("data", big(kind), big(0), typeof what === "string" ? utf8(what) : what));
  for (const plain of [true, false]) {
    const list = box(
      "ilst",
      said("\u00a9nam", 1, "Blåbær"),
      said("\u00a9ART", 1, "Somebody"),
      said("tmpo", 21, [0, 174]),
      box(
        "----",
        box("mean", big(0), "com.apple.iTunes"),
        box("name", big(0), "initialkey"),
        box("data", big(1), big(0), "8A"),
      ),
      said("covr", 13, JPEG),
    );
    const meta = bytes(plain ? [] : big(0), box("hdlr", new Array(24).fill(0)), list);
    const file = bytes(
      box("ftyp", "M4A ", big(0)),
      box("mdat", new Array(5000).fill(1)),
      box("moov", box("mvhd", new Array(100).fill(0)), box("udta", box("meta", meta))),
    );
    const { tags, read } = await tagsOf(file);
    assert.deepEqual(words(tags), {
      title: "Blåbær",
      artist: "Somebody",
      bpm: 174,
      key: "8A",
      picture: true,
    });
    assert.ok(read < 1000);
  }
});

const lines = (...all: string[]) =>
  bytes(
    little(3),
    "me!",
    little(all.length),
    ...all.flatMap((l) => [Uint8Array.from(little(utf8(l).length)), utf8(l)]),
  );
const cover = bytes(
  big(3),
  big(10),
  "image/jpeg",
  big(0),
  new Array(16).fill(0),
  big(JPEG.length),
  JPEG,
);

test("a FLAC, an Ogg and an Opus say it in lines", async () => {
  const block = (kind: number, b: Uint8Array) => bytes(kind, big(b.length, 3), b);
  const flac = bytes(
    "fLaC",
    block(0, new Uint8Array(34)),
    block(4, lines("title=Eins", "ARTIST=A", "Artist=B", "bpm=90", "INITIALKEY=Am")),
    block(6 | 128, cover),
    MUSIC,
  );
  assert.deepEqual(words((await tagsOf(flac)).tags), {
    title: "Eins",
    artist: "A, B",
    bpm: 90,
    key: "Am",
    picture: true,
  });
  /** A stream in pages: each says how long its pieces are, and one that has 255 goes on. */
  const page = (...packets: Uint8Array[]) => {
    const table = packets.flatMap((p) => [
      ...new Array(Math.floor(p.length / 255)).fill(255),
      p.length % 255,
    ]);
    return bytes("OggS", new Array(22).fill(0), table.length, table, ...packets);
  };
  const big64 = btoa(String.fromCharCode(...cover));
  const said = lines(
    "TITLE=Zwei",
    `METADATA_BLOCK_PICTURE=${big64}`,
    "ARTIST=Ć",
    `COMMENT=${"x".repeat(900)}`,
  );
  const opus = bytes(page(bytes("OpusHead", 1)), page(bytes("OpusTags", said)), MUSIC);
  assert.deepEqual(words((await tagsOf(opus)).tags), { title: "Zwei", artist: "Ć", picture: true });
  const vorbis = bytes(
    page(bytes(1, "vorbis")),
    page(bytes(3, "vorbis", said), bytes(5, "vorbis")),
  );
  assert.equal((await tagsOf(vorbis)).tags.title, "Zwei");
});

test("a WAV and an AIFF say it in pieces", async () => {
  const piece = (name: string, b: Uint8Array, turned = false) =>
    bytes(name, turned ? big(b.length) : little(b.length), b, b.length % 2 ? 0 : []);
  const wav = bytes(
    "RIFF",
    little(0),
    "WAVE",
    piece("fmt ", new Uint8Array(16)),
    piece("LIST", bytes("INFO", piece("INAM", bytes("Three\0")), piece("IART", bytes("C\0")))),
    piece("data", MUSIC),
    piece("id3 ", id3(3, 0, frame3("TBPM", 0, "140"))),
  );
  assert.deepEqual((await tagsOf(wav)).tags, { title: "Three", artist: "C", bpm: 140 });
  const aiff = bytes(
    "FORM",
    big(0),
    "AIFF",
    piece("SSND", MUSIC, true),
    piece("NAME", bytes("Four"), true),
  );
  assert.deepEqual((await tagsOf(aiff)).tags, { title: "Four" });
});

test("whatever is in a file, it is read to an end and nothing is thrown", async () => {
  assert.deepEqual((await tagsOf(new Uint8Array(0))).tags, {});
  assert.deepEqual((await tagsOf(MUSIC)).tags, {});
  const whole = bytes(
    id3(3, 0, frame3("TIT2", 0, "Cut"), frame3("APIC", 1, "x\0", 3, utf16("y"))),
    MUSIC,
  );
  for (let n = 0; n < 120; n++) await tagsOf(whole.slice(0, n));
  const begins = [
    "ID3",
    "fLaC",
    "OggS",
    "RIFF\0\0\0\0WAVE",
    "FORM\0\0\0\0AIFF",
    "\0\0\0\x10ftypM4A \0\0\0\0",
  ];
  begins.forEach((b) => assert.ok(b));
  for (let k = 0; k < 240; k++) {
    const some = Uint8Array.from({ length: 400 }, (_, i) =>
      Math.floor(seeded(k * 401 + i) * (k % 3 ? 256 : 12)),
    );
    await tagsOf(bytes(begins[k % begins.length] as string, some));
  }
});

test("a file that says nothing of itself has at least a name", () => {
  const is = (name: string, title: string, artist?: string) =>
    assert.deepEqual(nameOfFile(name), { title, ...(artist && { artist }) });
  is("01 - Somebody - Their Song.mp3", "Their Song", "Somebody");
  is("Somebody – Their Song (live) - 1999.flac", "Their Song (live) - 1999", "Somebody");
  is("07. Their Song.m4a", "Their Song");
  is("1-03 Their Song.mp3", "Their Song");
  is("12 - Their Song.mp3", "Their Song");
  is("04-some_body-their_song-label.mp3", "their song", "some body");
  is("99 Balloons.mp3", "99 Balloons");
  is("2001.mp3", "2001");
  is("a folder/their_song.wav", "their song");
});

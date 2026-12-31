#!/usr/bin/env node
/**
 * Speaks every step of a set of guides into audio files, once, on a computer
 * or a CI runner. Playing them costs nothing and tells nobody anything.
 *
 *   MODEL=voice.onnx sitekit-guide-voice src/guides.ts public/voice [say.json]
 *
 * The first file exports GUIDES (a `.ts` without imports works from Node 22.18).
 * `say.json` is a list of [written, spoken] pairs for names and foreign words.
 * Needs ffmpeg and Piper (`pip install piper-tts`; PIPER=path if not on PATH).
 * Choose a voice whose licence allows your use. `index.json` notes what each
 * file says; `guideProblems({ spoken })` compares it with the text. `cues.json`
 * notes when each sentence begins, heard from the silence between them, so the
 * film shows it as it is said. Without MODEL only that is brought up to date.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sentences, voiceLines } from '../dist/guide/index.js';

const [source, target, sayFile] = process.argv.slice(2);
const { PIPER = 'piper', MODEL, PACE = '1.05' } = process.env;
if (!source || !target) {
  console.error('MODEL=voice.onnx sitekit-guide-voice <guides module> <folder> [say.json]');
  process.exit(1);
}
const { GUIDES } = await import(pathToFileURL(resolve(source)).href);
const say = sayFile ? JSON.parse(readFileSync(sayFile, 'utf8')) : [];
const out = resolve(target);
const index = join(out, 'index.json');
mkdirSync(out, { recursive: true });
const before = existsSync(index) ? JSON.parse(readFileSync(index, 'utf8')) : {};
const lines = voiceLines(GUIDES);
const work = mkdtempSync(join(tmpdir(), 'guide-voice-'));
for (const [file, text] of Object.entries(lines)) {
  const to = join(out, `${file}.m4a`);
  if (before[file] === text && existsSync(to)) continue;
  if (!MODEL) throw new Error(`${file} says something else now: record it again, with MODEL`);
  const wav = join(work, `${file}.wav`);
  const input = say.reduce((said, [written, spoken]) => said.replaceAll(written, spoken), text);
  execFileSync(
    PIPER,
    ['-m', MODEL, '-f', wav, '--sentence-silence', '0.35', '--length-scale', PACE],
    { input },
  );
  const encode = '-ar 44100 -ac 1 -c:a aac -b:a 56k -map_metadata -1 -movflags +faststart'.split(
    ' ',
  );
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-18', ...encode, to]);
  console.log(file);
}
for (const name of readdirSync(out))
  if (name.endsWith('.m4a') && !(name.slice(0, -4) in lines)) rmSync(join(out, name));

/** Seconds at which each sentence begins; nothing when the silences do not add up. */
function cues(file, text) {
  const heard = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-i', file, '-af', 'silencedetect=noise=-38dB:d=0.3', '-f', 'null', '-'],
    { encoding: 'utf8' },
  ).stderr;
  const ends = [...heard.matchAll(/silence_end: ([\d.]+)/g)].map((match) => Number(match[1]));
  const count = sentences(text).length;
  // Some voices leave a silence at the very end as well.
  return ends.length === count || ends.length === count - 1
    ? [0, ...ends.slice(0, count - 1).map((at) => Number((at - 0.1).toFixed(2)))]
    : null;
}
const starts = {};
for (const [file, text] of Object.entries(lines)) {
  const found = cues(join(out, `${file}.m4a`), text);
  if (found) starts[file] = found;
  else console.warn(`${file}: sentences and silences do not match, its timing is estimated`);
}
writeFileSync(join(out, 'cues.json'), `${JSON.stringify(starts)}\n`);
rmSync(work, { recursive: true, force: true });
writeFileSync(index, `${JSON.stringify(lines, null, 2)}\n`);

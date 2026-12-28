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
 * file says; `guideProblems({ spoken })` compares it with the text.
 */
import { execFileSync } from 'node:child_process';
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
import { voiceLines } from '../dist/guide/index.js';

const [source, target, sayFile] = process.argv.slice(2);
const { PIPER = 'piper', MODEL, PACE = '1.05' } = process.env;
if (!source || !target || !MODEL) {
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
rmSync(work, { recursive: true, force: true });
writeFileSync(index, `${JSON.stringify(lines, null, 2)}\n`);

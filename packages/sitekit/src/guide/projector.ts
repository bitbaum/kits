'use client';
import { useEffect, useRef, useState } from 'react';
import { beatAt, timeline, type Beat } from './film.js';
import { findSpot } from './camera.js';

/** A breath after the last line, before the next step. */
const BREATH = 0.9;
/** How long to wait for a page to show its part before speaking anyway. */
const PAGE_PATIENCE = 2.5;

/** Where the lines of each recording begin (`cues.json`), once per page. */
const cueFiles = new Map<string, Promise<Record<string, number[]>>>();
function cuesIn(folder: string) {
  let file = cueFiles.get(folder);
  if (!file) {
    file = fetch(`${folder}/cues.json`)
      .then((answer) => (answer.ok ? (answer.json() as Promise<Record<string, number[]>>) : {}))
      .catch(() => ({}));
    cueFiles.set(folder, file);
  }
  return file;
}

interface Scene {
  /** Changes with the step. */
  key: string;
  beats: readonly Beat[];
  running: boolean;
  /** Folder and file of the voice; null when it shall be silent. */
  voice: { folder: string; name: string } | null;
  /** After the last line. */
  onEnd: () => void;
}

/**
 * Runs one step: which line is on screen, with or without a voice. ONE audio
 * element for the whole film, because a phone lets an element speak by itself
 * only after a finger has started it once.
 */
export function useProjector({ key, beats, running, voice, onEnd }: Scene) {
  const [at, setAt] = useState({ key: '', beat: 0, length: 0 });
  const [refused, setRefused] = useState(false);
  const speaker = useRef<HTMLAudioElement | null>(null);
  const beat = at.key === key ? at.beat : 0;

  // What the running clock reads without starting over.
  const live = useRef({ beats, beat, onEnd });
  useEffect(() => {
    live.current = { beats, beat, onEnd };
  });
  const jumpTo = useRef<number | null>(null);

  const audio = () => (speaker.current ??= new Audio());
  const folder = voice?.folder;
  const name = voice?.name;
  const speaks = Boolean(voice) && !refused;

  useEffect(() => {
    if (!running) return;
    const lines = live.current.beats;
    let starts = timeline(lines);
    let sound: 'none' | 'starting' | 'on' = 'none';
    let begun = false;
    let over = false;
    let gone = false;
    let time = 0;
    let waited = 0;
    let last = performance.now();
    let frame = 0;

    const say = (line: number) => {
      const length = (starts[line + 1] ?? 0) - (starts[line] ?? 0);
      setAt({ key, beat: line, length });
    };
    const seek = (line: number) => {
      time = starts[line] ?? 0;
      over = false;
      if (sound === 'on') {
        const player = audio();
        if (lines[line]?.kind === 'try') player.pause();
        else {
          player.currentTime = time;
          if (player.paused) player.play().catch(() => undefined);
        }
      }
      say(line);
    };
    const begin = async () => {
      begun = true;
      const from = live.current.beat;
      if (!speaks || !folder || !name) return seek(from);
      sound = 'starting';
      const player = audio();
      const source = `${folder}/${name}.m4a`;
      if (player.getAttribute('src') !== source) player.src = source;
      try {
        const [cues] = await Promise.all([cuesIn(folder), player.play()]);
        if (gone) return;
        starts = timeline(lines, { duration: player.duration, starts: cues[name] });
        sound = 'on';
      } catch {
        // Not allowed yet, or no recording: the words go on by themselves.
        if (gone) return;
        sound = 'none';
        setRefused(true);
      }
      seek(from);
    };
    const run = (now: number) => {
      frame = requestAnimationFrame(run);
      const passed = Math.min((now - last) / 1000, 0.25);
      last = now;
      if (!begun) {
        waited += passed;
        if (findSpot(lines[0]?.spot ?? '') || waited > PAGE_PATIENCE) void begin();
        return;
      }
      if (sound === 'starting' || over) return;
      if (jumpTo.current !== null) {
        seek(jumpTo.current);
        jumpTo.current = null;
        return;
      }
      const player = speaker.current;
      if (sound === 'on' && player && !player.paused && !player.ended) time = player.currentTime;
      else time += passed;
      const line = beatAt(starts, time);
      if (line !== live.current.beat) say(line);
      if (time > (starts[starts.length - 1] ?? 0) + BREATH) {
        over = true;
        live.current.onEnd();
      }
    };
    frame = requestAnimationFrame(run);
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      speaker.current?.pause();
    };
  }, [key, running, speaks, folder, name]);

  return {
    beat,
    /** Seconds the line stays, for words that appear as they are said. */
    length: at.key === key ? at.length : 0,
    /** The browser would not let it speak without a tap. */
    refused,
    /** Go to a line of this step. */
    jump(line: number) {
      if (running) jumpTo.current = line;
      else setAt({ key, beat: line, length: 0 });
    },
    /** Call from a tap, so that the voice may speak from then on. */
    unlock(file?: string) {
      setRefused(false);
      if (!file) return;
      const player = audio();
      if (player.getAttribute('src') === file) return;
      player.src = file;
      player.play().catch(() => undefined);
      player.pause();
    },
  };
}

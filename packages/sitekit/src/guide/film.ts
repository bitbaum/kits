import type { GuideStep } from './index.js';

/** One line of the film: what is said, and what lies in the light meanwhile. */
export interface Beat {
  say: string;
  spot: string;
  /** The task opens a step; `try` closes it and is shown, never spoken. */
  kind: 'task' | 'text' | 'try';
}

/** A text as its sentences. Write «for example» out: «e. g.» would end one. */
export function sentences(text: string): string[] {
  return text
    .replace(/([.!?؟])\s+/gu, '$1\n')
    .split('\n')
    .filter(Boolean);
}

/** A step as the film shows it: its task, its sentences, and what to try. */
export function beatsOf(step: GuideStep): Beat[] {
  return [
    { say: step.task, spot: step.spot, kind: 'task' },
    ...sentences(step.text).map((say, index): Beat => ({
      say,
      spot: step.shots?.[index] ?? step.spot,
      kind: 'text',
    })),
    ...(step.try ? [{ say: step.try, spot: step.spot, kind: 'try' } satisfies Beat] : []),
  ];
}

/** Seconds somebody needs to look and read a line, without a voice. */
export function readingTime(line: string): number {
  return 1.3 + line.length * 0.055;
}

/** What a recording says about its own timing: where each spoken line begins. */
export interface Recording {
  duration: number;
  starts?: readonly number[];
}

/**
 * When each line begins, in seconds, and at the end when the last one is over.
 * With a voice the lines follow it, by the recording's own marks or, without
 * any, by each line's share of the letters. Without a voice they follow a reader.
 */
export function timeline(beats: readonly Beat[], voice?: Recording): number[] {
  const spoken = beats.filter((beat) => beat.kind !== 'try');
  const letters = spoken.reduce((sum, beat) => sum + beat.say.length, 0);
  const marked = voice?.starts?.length === spoken.length ? voice.starts : undefined;
  const starts = [0];
  beats.forEach((beat, index) => {
    const begin = starts[index] ?? 0;
    if (!voice || beat.kind === 'try') starts.push(begin + readingTime(beat.say));
    else if (index === spoken.length - 1) starts.push(voice.duration);
    else starts.push(marked?.[index + 1] ?? begin + (voice.duration * beat.say.length) / letters);
  });
  return starts;
}

/** The line on screen at a moment. */
export function beatAt(starts: readonly number[], time: number): number {
  let beat = 0;
  while (beat < starts.length - 2 && (starts[beat + 1] ?? Infinity) <= time) beat++;
  return beat;
}

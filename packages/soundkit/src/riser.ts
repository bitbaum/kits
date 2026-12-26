/**
 * What is heard over a record while it builds up (`Desk.build`): a breath of
 * noise that climbs, a snare that comes twice as often every few beats, one beat
 * of silence, and the blow it lands on. Drawn from noise and sines, like the
 * drums. All of it is written down for the clock at once, so it cannot stumble.
 */
import { drumKit } from "./beat.js";

export type Climb = {
  /** The clock: where it begins, and where it breaks loose. */
  from: number;
  at: number;
  /** Seconds to a beat. */
  every: number;
};
export type Riser = { start(c: Climb): void; stop(): void };

/** The strikes of the snare, in beats before the end: one a beat, then two, then four. */
export function strikes(beats: number): { before: number; loud: number }[] {
  const out: { before: number; loud: number }[] = [];
  for (let left = beats; left > 1 + 1e-6;) {
    out.push({
      before: left,
      loud: 0.16 + 0.5 * Math.pow(1 - (left - 1) / Math.max(1, beats - 1), 1.4),
    });
    left -= left > beats / 2 + 1e-6 ? 1 : left > beats / 4 + 1e-6 ? 0.5 : 0.25;
  }
  return out;
}

export function createRiser(ctx: BaseAudioContext, to: AudioNode): Riser {
  let out: GainNode | null = null;
  function stop() {
    const was = out;
    out = null;
    if (!was) return;
    was.gain.cancelScheduledValues(ctx.currentTime);
    was.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    setTimeout(() => was.disconnect(), 300);
  }
  return {
    stop,
    start({ from, at, every }) {
      stop();
      const o = ctx.createGain();
      o.gain.value = 0.85;
      o.connect(to);
      out = o;
      const t0 = Math.max(from, ctx.currentTime + 0.02);
      const quiet = Math.max(t0 + 0.05, at - every); // the last beat holds its breath
      const kit = drumKit(ctx, o);
      for (const s of strikes((at - t0) / every))
        kit.strike("snare", at - s.before * every, s.loud);
      const n = ctx.createBufferSource();
      const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = b.getChannelData(0);
      let a = 1;
      for (let i = 0; i < d.length; i++) {
        a = (Math.imul(a, 1664525) + 1013904223) | 0;
        d[i] = a / 2147483648;
      }
      n.buffer = b;
      n.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 1.4;
      band.frequency.setValueAtTime(300, t0);
      band.frequency.exponentialRampToValueAtTime(7000, quiet);
      const loud = ctx.createGain();
      loud.gain.setValueAtTime(0.004, t0);
      loud.gain.exponentialRampToValueAtTime(0.5, quiet);
      loud.gain.setTargetAtTime(0, quiet, 0.03);
      n.connect(band).connect(loud).connect(o);
      n.start(t0);
      n.stop(at + 0.1);
      // the blow: a deep fall, and a hiss that rings out
      const fall = ctx.createOscillator();
      fall.frequency.setValueAtTime(110, at);
      fall.frequency.exponentialRampToValueAtTime(32, at + 0.5);
      const under = ctx.createGain();
      under.gain.setValueAtTime(0, at);
      under.gain.linearRampToValueAtTime(0.7, at + 0.004);
      under.gain.exponentialRampToValueAtTime(0.001, at + 1.1);
      fall.connect(under).connect(o);
      fall.start(at);
      fall.stop(at + 1.2);
      const ring = ctx.createBufferSource();
      ring.buffer = b;
      const air = ctx.createBiquadFilter();
      air.type = "highpass";
      air.frequency.value = 5200;
      const wash = ctx.createGain();
      wash.gain.setValueAtTime(0, at);
      wash.gain.linearRampToValueAtTime(0.28, at + 0.003);
      wash.gain.exponentialRampToValueAtTime(0.001, at + 1.8);
      ring.connect(air).connect(wash).connect(o);
      ring.start(at);
      ring.stop(at + 1.9);
    },
  };
}

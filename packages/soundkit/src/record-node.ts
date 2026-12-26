/** A record on a turntable, as a page holds it: what plays it runs in the sound thread (`record-worklet`). */
import type { StretchOrder } from "./deck.js";
import type { HandNow, HandOrder, RecordOrder, RecordSays } from "./record.js";

/** The name it is registered under in the sound thread. */
export const RECORD = "soundkit-record";

/**
 * How long before its moment an order should be on its way, in seconds: a
 * message needs a moment to the sound thread. One that comes too late still
 * finds its place: the record is then where it would have been.
 */
export const RECORD_AHEAD = 0.03;

export type RecordNode = {
  /** What is to be joined to the rest of the sound: two channels. */
  node: AudioWorkletNode;
  /** What a deck tells it (`createDeck`: it is its `stretch`). */
  schedule(o: StretchOrder): void;
  /** A recording of so many samples is to come, in parts of `size`; what was there is gone. */
  layOut(total: number, size: number): void;
  /** A part of it is here. What `give` names is moved, not copied: then the page has it no longer. */
  lay(part: number, channels: Float32Array[], give?: Transferable[]): void;
  /** Nothing lies on it any more. */
  drop(): void;
  /** The drums of a part, 16384 being full level; null: they are no longer needed. */
  addDrums(part: number, channels: Int16Array[] | null, give?: Transferable[]): void;
  /** How loud the drums in it are, and the rest of it: 1 is as recorded. */
  setLoud(drums: number, music: number): void;
  /** A piece of the recording, as it lies there. */
  partOf(from: number, count: number): Promise<Float32Array[]>;
  /** A hand on it, or the motor. */
  hand(o: HandOrder): void;
};

/** One record. `ctx` has to know the module (`ctx.audioWorklet.addModule`); `onHand` is told where a hand has it, some thirty times a second. */
export function createRecord(ctx: BaseAudioContext, onHand?: (now: HandNow) => void): RecordNode {
  const node = new AudioWorkletNode(ctx, RECORD, {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [2],
  });
  const waits = new Map<number, (channels: Float32Array[]) => void>();
  let asked = 0;
  const tell = (m: RecordOrder, give: Transferable[] = []) => node.port.postMessage(m, give);
  node.port.onmessage = ({ data }: MessageEvent<RecordSays>) => {
    if ("hand" in data) return onHand?.(data.hand);
    waits.get(data.ask)?.(data.channels);
    waits.delete(data.ask);
  };
  return {
    node,
    schedule: (o) => tell({ schedule: o }),
    layOut: (total, size) => tell({ layOut: total, size }),
    lay: (part, channels, give) => tell({ part, channels }, give),
    drop: () => tell({ layOut: 0, size: 1 }),
    addDrums: (part, channels, give) => tell({ drums: part, channels }, give),
    setLoud: (drums, music) => tell({ loud: { drums, music } }),
    hand: (o) => tell({ hand: o }),
    partOf(from, count) {
      const ask = ++asked;
      return new Promise((ok) => {
        waits.set(ask, ok);
        tell({ ask, from, count });
      });
    },
  };
}

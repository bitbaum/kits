/**
 * The record in a browser's sound thread. Bundle it into one file and hand that
 * to `audioWorklet.addModule`; `createRecord` makes the node that goes with it.
 */
import { RecordPlayer, type RecordOrder, type RecordSays } from "./record.js";
import { RECORD } from "./record-node.js";

// what a sound thread has and a page has not
declare const sampleRate: number;
declare const currentFrame: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, of: new () => AudioWorkletProcessor): void;

class RecordProcessor extends AudioWorkletProcessor {
  private readonly player = new RecordPlayer(sampleRate, (m: RecordSays) =>
    this.port.postMessage(m, "channels" in m ? m.channels.map((c) => c.buffer) : []),
  );
  private readonly spare = new Float32Array(128);
  constructor() {
    super();
    this.port.onmessage = ({ data }: MessageEvent<RecordOrder>) =>
      this.player.tell(data, currentFrame);
  }
  process(_: Float32Array[][], [out]: Float32Array[][]): boolean {
    const left = out?.[0];
    if (left) this.player.play(currentFrame, left, out[1] ?? this.spare, left.length);
    return true;
  }
}
registerProcessor(RECORD, RecordProcessor);

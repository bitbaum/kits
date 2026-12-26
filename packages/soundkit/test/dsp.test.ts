import { test } from "node:test";
import assert from "node:assert/strict";
import { fft, seeded } from "@bitbaum/soundkit";
import { framesOf, hann } from "../dist/dsp.js";

const noise = (n: number, seed: number) =>
  Float32Array.from({ length: n }, (_, i) => seeded(seed + i) * 2 - 1);

test("the transform is the plain sum, for every length", () => {
  for (const n of [2, 4, 8, 16, 32, 64, 128]) {
    const [a, b] = [noise(n, 1), noise(n, 900)];
    const [re, im] = [a.slice(), b.slice()];
    fft(re, im);
    for (let k = 0; k < n; k++) {
      let [r, m] = [0, 0];
      for (let i = 0; i < n; i++) {
        const turn = (-2 * Math.PI * ((k * i) % n)) / n;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        r += (a[i] as number) * c - (b[i] as number) * s;
        m += (a[i] as number) * s + (b[i] as number) * c;
      }
      const off = Math.hypot(r - (re[k] as number), m - (im[k] as number));
      assert.ok(off < 1e-5, `${n}, ${k}: off by ${off}`);
    }
  }
});

test("frames that go through one transform in twos are what each is alone", () => {
  const x = noise(3000, 5);
  for (const count of [1, 2, 7]) {
    const got: number[][] = [];
    framesOf(x, { size: 512, hop: 400, count, from: 128 }, (power, f) => {
      assert.equal(f, got.length);
      got.push([...power]);
    });
    assert.equal(got.length, count);
    got.forEach((power, f) => {
      const w = hann(512);
      // what lies past the end is silence
      const re = Float32Array.from({ length: 512 }, (_, i) => {
        return (x[128 + 400 * f + i] ?? 0) * (w[i] as number);
      });
      const im = new Float32Array(512);
      fft(re, im);
      power.forEach((p, k) => {
        const alone = (re[k] as number) ** 2 + (im[k] as number) ** 2;
        assert.ok(Math.abs(p - alone) < 1e-3 * (1 + alone), `${f}, ${k}: ${p} is not ${alone}`);
      });
    });
  }
});

import { observable } from "mobx";
import { createMemo, createRoot, createSignal } from "solid-js";
import { enableObservableTracking } from "../../dist/index.js";

enableObservableTracking();

const box = observable.box(1);
const [signal] = createSignal(2);
const readBox = () => box.get();
const readSignal = () => signal();
const width = 64;
const rows = 1500;

function measure(mobxPerRow) {
  const start = performance.now();
  for (let batch = 0; batch < rows; batch += 25) {
    createRoot((dispose) => {
      for (let row = 0; row < 25; row++) {
        for (let i = 0; i < width; i++) {
          createMemo(i < mobxPerRow ? readBox : readSignal)();
        }
      }
      dispose();
    });
  }
  return performance.now() - start;
}

for (const count of [0, 16, 64]) {
  for (let i = 0; i < 3; i++) measure(count);
  const samples = Array.from({ length: 11 }, () => measure(count));
  samples.sort((a, b) => a - b);
  console.log(`${count}/${width} MobX reads per row, median ${samples[5].toFixed(1)} ms`);
}

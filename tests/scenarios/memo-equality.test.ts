import { beforeEach, describe, it, expect } from "vitest";
import { observable, action } from "mobx";
import { createEffect, createMemo, createRoot } from "solid-js";
import { enableObservableTracking } from "../../src";

describe("Solid memos with equals: false", () => {
  beforeEach(enableObservableTracking);

  it("re-notifies Solid when memo re-runs with the same primitive", () => {
    const store = observable({ value: 1, tick: 0 });
    const ticks: number[] = [];

    const dispose = createRoot((d) => {
      // Changing `tick` re-runs memo while `value` stays the same.
      const value = createMemo(() => {
        void store.tick;
        return store.value;
      }, undefined, { equals: false });
      createEffect(() => {
        ticks.push(value());
      });
      return d;
    });

    expect(ticks).toEqual([1]);

    action(() => {
      store.tick = 1;
    })();
    expect(ticks).toEqual([1, 1]);

    action(() => {
      store.tick = 2;
    })();
    expect(ticks).toEqual([1, 1, 1]);

    dispose();
  });

  it("re-notifies Solid when memo re-runs with the same object reference", () => {
    const shared = { id: 1 };
    const store = observable({ item: shared, tick: 0 });
    const ticks: Array<{ id: number }> = [];

    const dispose = createRoot((d) => {
      const item = createMemo(() => {
        void store.tick;
        return store.item;
      }, undefined, { equals: false });
      createEffect(() => {
        ticks.push(item());
      });
      return d;
    });

    expect(ticks).toHaveLength(1);

    action(() => {
      store.tick = 1;
    })();
    expect(ticks).toHaveLength(2);
    // Same observable proxy reference (MobX wraps plain objects).
    expect(ticks[1]).toBe(ticks[0]);

    dispose();
  });
});

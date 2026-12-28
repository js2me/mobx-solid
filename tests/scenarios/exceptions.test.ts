import { describe, it, expect, vi, beforeEach } from "vitest";
import { observable, action } from "mobx";
import { createRoot, createEffect, createMemo } from "solid-js";
import { enableObservableTracking } from "../../src/enable-observable-tracking";

describe("scenario: exceptions in reactive computations", () => {
  beforeEach(() => {
    enableObservableTracking();
  });

  describe("enableObservableTracking — exceptions in tracked computations", () => {
    it("createEffect that throws on re-run — effect stays alive and recovers", () => {
      const store = observable({ count: 0 });
      const values: number[] = [];

      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      createRoot((d) => {
        createEffect(() => {
          if (store.count > 5) throw new Error("too big");
          values.push(store.count);
        });
        return d;
      });

      expect(values).toEqual([0]);

      action(() => { store.count = 3; })();
      expect(values).toEqual([0, 3]);

      // Exception — effect doesn't push, MobX logs warning
      action(() => { store.count = 10; })();
      expect(values).toEqual([0, 3]);

      // Recovery — effect re-runs successfully
      action(() => { store.count = 4; })();
      expect(values).toEqual([0, 3, 4]);

      warnSpy.mockRestore();
    });

    it("createMemo that throws on re-run — returns undefined during exception, then recovers", () => {
      const store = observable({ count: 0 });

      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      let memo!: () => number;
      createRoot((d) => {
        memo = createMemo(() => {
          if (store.count > 5) throw new Error("too big");
          return store.count;
        });
        return d;
      });

      expect(memo()).toBe(0);

      action(() => { store.count = 3; })();
      expect(memo()).toBe(3);

      // Exception — Solid's memo returns undefined when computation throws
      action(() => { store.count = 10; })();
      expect(memo()).toBe(undefined);

      // Recovery — memo re-evaluates successfully
      action(() => { store.count = 4; })();
      expect(memo()).toBe(4);

      warnSpy.mockRestore();
    });
  });
});

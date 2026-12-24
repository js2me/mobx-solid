import { observable, onReactionError, Reaction, runInAction } from "mobx";
import { createMemo, createRoot, createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { disableObservableTracking, enableObservableTracking } from "../../src";
import { getTrackingState } from "../../src/internals";
import { observerCount } from "../basic/helpers";

describe("tracking Solid-only computations", () => {
  beforeEach(enableObservableTracking);
  afterEach(() => {
    vi.restoreAllMocks();
    disableObservableTracking();
  });

  it("uses one tracker across consecutive Solid-only memos", () => {
    const register = vi.spyOn(getTrackingState().reactions, "add");
    const track = vi.spyOn(Reaction.prototype, "track");
    const [value] = createSignal(2);
    const dispose = createRoot((dispose) => {
      for (let i = 0; i < 1000; i++) createMemo(() => value() + i)();
      return dispose;
    });

    expect(track.mock.calls.length).toBeGreaterThanOrEqual(1000);
    expect(new Set(track.mock.contexts).size).toBe(1);
    expect(register).not.toHaveBeenCalled();
    expect(getTrackingState().reactions.size).toBe(0);
    dispose();
  });

  it("subscribes when a Solid signal first selects an observable branch", () => {
    const store = observable({ count: 1 });
    const [enabled, setEnabled] = createSignal(false);
    const { dispose, first, second } = createRoot((dispose) => {
      const first = createMemo(() => enabled() ? store.count : 0);
      const second = createMemo(() => store.count * 2);
      return { dispose, first, second };
    });

    expect(first()).toBe(0);
    expect(observerCount(store, "count")).toBe(1);
    setEnabled(true);
    expect(observerCount(store, "count")).toBe(2);
    runInAction(() => { store.count = 3; });
    expect([first(), second()]).toEqual([3, 6]);
    setEnabled(false);
    expect(observerCount(store, "count")).toBe(1);
    dispose();
    expect(observerCount(store, "count")).toBe(0);
  });

  it("keeps nested computations independent of their parent", () => {
    const store = observable({ count: 1 });
    const dispose = createRoot((dispose) => {
      createMemo(() => 1)();
      const outer = createMemo(() => {
        const inner = createMemo(() => store.count);
        return inner;
      });
      expect(outer()()).toBe(1);
      runInAction(() => { store.count = 2; });
      expect(outer()()).toBe(2);
      expect(observerCount(store, "count")).toBe(1);
      return dispose;
    });
    dispose();
    expect(observerCount(store, "count")).toBe(0);
  });

  it("does not share a failed reaction exposed to an error handler", () => {
    const store = observable({ count: 0 });
    let failed: Reaction | undefined;
    const stop = onReactionError((_, derivation) => {
      if (derivation instanceof Reaction) failed = derivation;
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const dispose = createRoot((dispose) => {
        createMemo(() => { throw new Error("failed first pass"); })();
        const next = createMemo(() => store.count);
        expect(failed).toBeDefined();
        failed!.dispose();
        runInAction(() => { store.count = 1; });
        expect(next()).toBe(1);
        return dispose;
      });
      dispose();
    } finally {
      stop();
    }
  });

  it("drops a subscription if the bridge restarts during its first run", () => {
    const store = observable({ count: 0 });
    const [tick, setTick] = createSignal(0);
    const { read, dispose } = createRoot((dispose) => {
      const read = createMemo(() => {
        const count = store.count;
        if (!tick()) {
          disableObservableTracking();
          enableObservableTracking();
        }
        return count;
      });
      return { read, dispose };
    });
    expect(read()).toBe(0);
    expect(observerCount(store, "count")).toBe(0);
    setTick(1);
    expect(observerCount(store, "count")).toBe(1);
    runInAction(() => { store.count = 2; });
    expect(read()).toBe(2);
    dispose();
    expect(observerCount(store, "count")).toBe(0);
  });

  it("never lends a tracker disposed during its first run", () => {
    const store = observable({ count: 0 });
    const dispose = createRoot((dispose) => {
      createMemo(() => disableObservableTracking())();
      enableObservableTracking();
      const next = createMemo(() => store.count);
      runInAction(() => { store.count = 1; });
      expect(next()).toBe(1);
      return dispose;
    });
    dispose();
  });
});

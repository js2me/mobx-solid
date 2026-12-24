import { observable, onReactionError } from "mobx";
import { createMemo, createRoot } from "solid-js";
import { expect, it, vi } from "vitest";
import { disableObservableTracking, enableObservableTracking } from "../../src";
import { observerCount } from "../basic/helpers";

// Isolate this case because a rethrow interrupts MobX 6 before it ends its batch.
it("disposes subscriptions on disable when an error handler rethrows during initial tracking", () => {
  const store = observable({ count: 0 });
  const failure = new Error("failed first pass");
  const stop = onReactionError((error) => { throw error; });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  enableObservableTracking();
  try {
    createRoot((dispose) => {
      try {
        expect(() => createMemo(() => {
          void store.count;
          throw failure;
        })()).toThrow(failure);
        expect(observerCount(store, "count")).toBe(1);
        disableObservableTracking();
        expect(observerCount(store, "count")).toBe(0);
      } finally {
        dispose();
      }
    });
  } finally {
    stop();
    log.mockRestore();
    disableObservableTracking();
  }
});

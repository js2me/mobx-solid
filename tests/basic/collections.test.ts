import { action, observable } from "mobx";
import { createMemo } from "solid-js";
import { beforeEach, describe, expect, it, onTestFinished } from "vitest";
import { enableObservableTracking } from "../../src";
import { collectValues, withRoot } from "./helpers";

describe("MobX collections in Solid computations", () => {
  beforeEach(enableObservableTracking);

  it("tracks array mutations and replacement in a memo", () => {
    const store = observable({ items: observable.array([1, 2, 3, 4]) });
    const { result: items, dispose } = withRoot(() => createMemo(() => [...store.items]));
    onTestFinished(dispose);

    expect(items()).toEqual([1, 2, 3, 4]);
    action(() => { store.items.splice(1, 2, 10, 20); })();
    expect(items()).toEqual([1, 10, 20, 4]);
    action(() => { store.items.shift(); })();
    expect(items()).toEqual([10, 20, 4]);
    action(() => { store.items.unshift(1, 0); })();
    expect(items()).toEqual([1, 0, 10, 20, 4]);
    action(() => { store.items = observable.array([1, 2, 3, 2]); })();
    expect(items()).toEqual([1, 2, 3, 2]);
    action(() => { store.items.remove(2); })();
    expect(items()).toEqual([1, 3, 2]);
    action(() => { store.items.clear(); })();
    expect(items()).toEqual([]);
  });

  it("tracks array contents in an effect and length in a memo", () => {
    const store = observable({ items: ["a", "b", "c"] });
    const { values, dispose } = collectValues(() => [...store.items]);
    const length = withRoot(() => createMemo(() => store.items.length));
    onTestFinished(dispose);
    onTestFinished(length.dispose);

    expect(values).toEqual([["a", "b", "c"]]);
    expect(length.result()).toBe(3);
    action(() => { store.items.splice(1, 1, "x"); })();
    expect(values.at(-1)).toEqual(["a", "x", "c"]);
    action(() => { store.items.push("d"); })();
    expect(values.at(-1)).toEqual(["a", "x", "c", "d"]);
    expect(length.result()).toBe(4);
    action(() => { store.items.shift(); })();
    expect(length.result()).toBe(3);
  });

  it("tracks map entries, membership and size independently", () => {
    const map = observable.map({ key: 1 });
    const { values, dispose } = collectValues(() => map.has("key"));
    const entry = withRoot(() => createMemo(() => map.get("key")));
    const size = withRoot(() => createMemo(() => map.size));
    onTestFinished(dispose);
    onTestFinished(entry.dispose);
    onTestFinished(size.dispose);

    expect(entry.result()).toBe(1);
    expect(size.result()).toBe(1);
    action(() => { map.set("key", 7); })();
    expect(entry.result()).toBe(7);
    action(() => { map.set("other", 2); })();
    expect(size.result()).toBe(2);
    expect(values).toEqual([true]);
    action(() => { map.delete("key"); })();
    expect(entry.result()).toBeUndefined();
    expect(size.result()).toBe(1);
    expect(values).toEqual([true, false]);
    action(() => { map.set("key", 99); })();
    expect(entry.result()).toBe(99);
    expect(values).toEqual([true, false, true]);
  });

  it("tracks set membership and size", () => {
    const set = observable.set(["ready"]);
    const { values, dispose } = collectValues(() => set.has("ready"));
    const size = withRoot(() => createMemo(() => set.size));
    onTestFinished(dispose);
    onTestFinished(size.dispose);

    expect(values).toEqual([true]);
    expect(size.result()).toBe(1);
    action(() => { set.delete("ready"); })();
    expect(values).toEqual([true, false]);
    expect(size.result()).toBe(0);
    action(() => { set.add("ready"); })();
    expect(values).toEqual([true, false, true]);
    expect(size.result()).toBe(1);
  });
});

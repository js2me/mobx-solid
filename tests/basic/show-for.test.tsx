import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  observable,
  action,
  onBecomeObserved,
  onBecomeUnobserved,
} from "mobx";
import { Show, For, createMemo, createSignal } from "solid-js";
import { render, cleanup } from "@solidjs/testing-library";
import { enableObservableTracking } from "../../src/enable-observable-tracking";
import { observerCount } from "./helpers";

describe("MobX observables inside Solid control flow", () => {
  beforeEach(() => {
    enableObservableTracking();
  });

  afterEach(() => {
    cleanup();
  });

  describe("<Show>", () => {
    it("toggles when an observable changes", () => {
      const store = observable({ visible: true, label: "Hello" });

      const View = () => (
        <Show when={store.visible}>
          <span data-testid="label">{store.label}</span>
        </Show>
      );

      const { getByTestId, queryByTestId } = render(() => <View />);
      expect(getByTestId("label").textContent).toBe("Hello");

      // Toggle visibility off via MobX mutation
      action(() => { store.visible = false; })();
      expect(queryByTestId("label")).toBeNull();

      // Toggle visibility back on
      action(() => { store.visible = true; })();
      expect(getByTestId("label").textContent).toBe("Hello");
    });

    it("releases child subscriptions on hide and recreates them on show", () => {
      const store = observable({ count: 0 });
      const [manualVisible, setManualVisible] = createSignal(true);
      let observed = 0;
      let unobserved = 0;

      onBecomeObserved(store, "count", () => { observed++; });
      onBecomeUnobserved(store, "count", () => { unobserved++; });

      const Counter = () => <span data-testid="v">{store.count}</span>;

      const View = () => (
        <Show when={manualVisible()}>
          <Counter />
        </Show>
      );

      render(() => <View />);

      expect(observed).toBe(1);
      expect(observerCount(store, "count")).toBe(1);

      setManualVisible(false);
      expect(observerCount(store, "count")).toBe(0);
      expect(unobserved).toBeGreaterThanOrEqual(1);

      setManualVisible(true);
      expect(observerCount(store, "count")).toBe(1);

      // Toggle off again — cleanup again
      setManualVisible(false);
      expect(observerCount(store, "count")).toBe(0);
    });

    it("keeps a parent memo active when the child is hidden", () => {
      const store = observable({ visible: true, count: 0 });
      const [manualVisible, setManualVisible] = createSignal(true);

      const Counter = () => <span data-testid="v">{store.count}</span>;

      const View = () => {
        const visible = createMemo(() => store.visible);
        return (
          <Show when={manualVisible() && visible()}>
            <Counter />
          </Show>
        );
      };

      const { unmount } = render(() => <View />);

      expect(observerCount(store, "visible")).toBe(1);
      expect(observerCount(store, "count")).toBe(1);

      setManualVisible(false);
      expect(observerCount(store, "visible")).toBe(1);
      expect(observerCount(store, "count")).toBe(0);   // inside Show → disposed

      // Toggle Show back on
      setManualVisible(true);
      expect(observerCount(store, "visible")).toBe(1);
      expect(observerCount(store, "count")).toBe(1);

      unmount();
      expect(observerCount(store, "visible")).toBe(0);
      expect(observerCount(store, "count")).toBe(0);
    });

    it("disposes nested subscriptions while keeping the parent memo", () => {
      const store = observable({
        show: true,
        user: { name: "Alice", age: 30 },
      });
      const [toggle, setToggle] = createSignal(true);

      const Nested = () => (
        <span data-testid="user">
          {store.user.name}:{store.user.age}
        </span>
      );

      const View = () => {
        const show = createMemo(() => store.show);
        return (
          <Show when={toggle() && show()}>
            <Nested />
          </Show>
        );
      };

      const { unmount } = render(() => <View />);

      expect(observerCount(store, "show")).toBe(1); // parent-level
      expect(observerCount(store.user, "name")).toBe(1); // inside Show
      expect(observerCount(store.user, "age")).toBe(1); // inside Show

      setToggle(false);
      expect(observerCount(store, "show")).toBe(1); // parent-level survives
      expect(observerCount(store.user, "name")).toBe(0); // inside Show → disposed
      expect(observerCount(store.user, "age")).toBe(0); // inside Show → disposed

      setToggle(true);
      expect(observerCount(store, "show")).toBe(1);
      expect(observerCount(store.user, "name")).toBe(1);
      expect(observerCount(store.user, "age")).toBe(1);

      // Full cleanup on View unmount
      unmount();
      expect(observerCount(store, "show")).toBe(0);
      expect(observerCount(store.user, "name")).toBe(0);
      expect(observerCount(store.user, "age")).toBe(0);
    });

    it("reads the current content after toggling the fallback", () => {
      const store = observable({ visible: true, content: "visible content" });

      const View = () => (
        <Show when={store.visible} fallback={<span data-testid="fallback">hidden</span>}>
          <span data-testid="content">{store.content}</span>
        </Show>
      );

      const { getByTestId, queryByTestId } = render(() => <View />);
      expect(getByTestId("content").textContent).toBe("visible content");

      // Change observable that drives Show condition
      action(() => { store.visible = false; })();
      expect(queryByTestId("content")).toBeNull();
      expect(getByTestId("fallback").textContent).toBe("hidden");

      // Change observable content while hidden — should not appear
      action(() => { store.content = "stale content"; })();
      expect(getByTestId("fallback").textContent).toBe("hidden");

      // Show again — content reflects latest state
      action(() => { store.visible = true; })();
      expect(getByTestId("content").textContent).toBe("stale content");
    });
  });

  describe("<For>", () => {
    it("updates the list on in-place mutations", () => {
      const store = observable({
        items: [
          { id: 1, label: "A" },
          { id: 2, label: "B" },
          { id: 3, label: "C" },
        ],
      });

      const Item = (props: { item: { id: number; label: string } }) => (
        <li data-testid={`item-${props.item.id}`}>{props.item.label}</li>
      );

      const List = () => (
        <ul>
          <For each={store.items}>
            {(item) => <Item item={item} />}
          </For>
        </ul>
      );

      const { getByTestId, queryByTestId } = render(() => <List />);
      expect(getByTestId("item-1").textContent).toBe("A");
      expect(getByTestId("item-2").textContent).toBe("B");
      expect(getByTestId("item-3").textContent).toBe("C");

      // Remove an item
      action(() => { store.items.splice(1, 1); })();
      expect(queryByTestId("item-2")).toBeNull();
      expect(getByTestId("item-1").textContent).toBe("A");
      expect(getByTestId("item-3").textContent).toBe("C");

      // Add an item
      action(() => { store.items.push({ id: 4, label: "D" }); })();
      expect(getByTestId("item-4").textContent).toBe("D");
    });

    it("releases item subscriptions on removal", () => {
      const store = observable({
        items: [
          { id: 1, value: 10 },
          { id: 2, value: 20 },
          { id: 3, value: 30 },
        ],
      });

      let observed = 0;
      let unobserved = 0;
      onBecomeObserved(store, "items", () => { observed++; });
      onBecomeUnobserved(store, "items", () => { unobserved++; });

      const Item = (props: { item: { id: number; value: number } }) =>
        <li data-testid={`val-${props.item.id}`}>{props.item.value}</li>;

      const List = () => (
        <ul data-testid="list">
          <For each={store.items}>
            {(item) => <Item item={item} />}
          </For>
        </ul>
      );

      const { unmount } = render(() => <List />);

      expect(observed).toBe(1);
      expect(observerCount(store, "items")).toBe(1);
      expect(observerCount(store.items[0], "value")).toBe(1);
      expect(observerCount(store.items[1], "value")).toBe(1);
      expect(observerCount(store.items[2], "value")).toBe(1);

      const removedItem = store.items[1];
      action(() => { store.items.splice(1, 1); })();
      // Removed item no longer observed
      expect(observerCount(removedItem, "value")).toBe(0);
      // Remaining items still observed
      expect(observerCount(store.items[0], "value")).toBe(1);
      expect(observerCount(store.items[1], "value")).toBe(1);

      unmount();
      expect(unobserved).toBe(1);
      expect(observerCount(store, "items")).toBe(0);
    });

    it("updates each item independently", () => {
      const store = observable({
        items: [
          { id: 1, count: 0 },
          { id: 2, count: 0 },
        ],
      });

      const Item = (props: { item: { id: number; count: number } }) =>
        <span data-testid={`cnt-${props.item.id}`}>{props.item.count}</span>;

      const List = () => (
        <div>
          <For each={store.items}>
            {(item) => <Item item={item} />}
          </For>
        </div>
      );

      const { getByTestId } = render(() => <List />);
      expect(getByTestId("cnt-1").textContent).toBe("0");
      expect(getByTestId("cnt-2").textContent).toBe("0");

      // Update only one item's count
      action(() => { store.items[0].count = 5; })();
      expect(getByTestId("cnt-1").textContent).toBe("5");
      expect(getByTestId("cnt-2").textContent).toBe("0");

      // Update the other item
      action(() => { store.items[1].count = 10; })();
      expect(getByTestId("cnt-1").textContent).toBe("5");
      expect(getByTestId("cnt-2").textContent).toBe("10");
    });

    it("disposes the list and items when Show hides them", () => {
      const store = observable({
        visible: true,
        items: [
          { id: 1, label: "A" },
          { id: 2, label: "B" },
        ],
      });
      const [toggle, setToggle] = createSignal(true);

      const Item = (props: { item: { id: number; label: string } }) =>
        <li data-testid={`lbl-${props.item.id}`}>{props.item.label}</li>;

      const List = () => (
        <ul>
          <For each={store.items}>
            {(item) => <Item item={item} />}
          </For>
        </ul>
      );

      const View = () => {
        const visible = createMemo(() => store.visible);
        return (
          <Show when={toggle() && visible()}>
            <List />
          </Show>
        );
      };

      const { unmount } = render(() => <View />);

      expect(observerCount(store, "visible")).toBe(1);
      expect(observerCount(store, "items")).toBe(1);
      expect(observerCount(store.items[0], "label")).toBe(1);
      expect(observerCount(store.items[1], "label")).toBe(1);

      setToggle(false);
      expect(observerCount(store, "visible")).toBe(1); // parent persists
      expect(observerCount(store, "items")).toBe(0); // inside Show → disposed
      expect(observerCount(store.items[0], "label")).toBe(0);
      expect(observerCount(store.items[1], "label")).toBe(0);

      // Show again — everything re-created inside Show
      setToggle(true);
      expect(observerCount(store, "visible")).toBe(1);
      expect(observerCount(store, "items")).toBe(1);
      expect(observerCount(store.items[0], "label")).toBe(1);
      expect(observerCount(store.items[1], "label")).toBe(1);

      // Full cleanup on View unmount
      unmount();
      expect(observerCount(store, "visible")).toBe(0);
      expect(observerCount(store, "items")).toBe(0);
    });

    it("replaces the list with a fallback and releases its subscriptions", () => {
      const store = observable({
        items: [{ id: 1, label: "X" }],
        showList: true,
      });

      const Item = (props: { item: { id: number; label: string } }) =>
        <li data-testid={`lbl-${props.item.id}`}>{props.item.label}</li>;

      const ListContent = () => (
        <ul>
          <For each={store.items}>
            {(item) => <Item item={item} />}
          </For>
        </ul>
      );

      const View = () => (
        <Show when={store.showList} fallback={<span data-testid="empty">No items</span>}>
          <ListContent />
        </Show>
      );

      const { getByTestId, queryByTestId, unmount } = render(() => <View />);

      expect(getByTestId("lbl-1").textContent).toBe("X");
      expect(observerCount(store, "showList")).toBe(1);
      expect(observerCount(store, "items")).toBe(1);

      // Toggle Show off via MobX mutation
      action(() => { store.showList = false; })();
      expect(queryByTestId("lbl-1")).toBeNull();
      expect(getByTestId("empty").textContent).toBe("No items");
      expect(observerCount(store, "showList")).toBe(1); // parent persists
      expect(observerCount(store, "items")).toBe(0);    // inside Show → disposed

      // Toggle back on
      action(() => { store.showList = true; })();
      expect(getByTestId("lbl-1").textContent).toBe("X");
      expect(observerCount(store, "items")).toBe(1);

      unmount();
      expect(observerCount(store, "showList")).toBe(0);
      expect(observerCount(store, "items")).toBe(0);
    });
  });
});

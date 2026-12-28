import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  observable,
  action,
  onBecomeObserved,
  onBecomeUnobserved,
} from "mobx";
import { createMemo, createSignal, Show } from "solid-js";
import { render, cleanup } from "@solidjs/testing-library";
import { enableObservableTracking } from "../../src/enable-observable-tracking";
import { observerCount } from "./helpers";

describe("Observable props", () => {
  beforeEach(() => {
    enableObservableTracking();
  });

  afterEach(() => {
    cleanup();
  });

  it("tracks the observable passed to a child", () => {
    const store = observable({ name: "Alice" });

    const Child = (props: { store: { name: string } }) =>
      <span data-testid="name">{props.store.name}</span>;

    const { getByTestId } = render(() => <Child store={store} />);
    expect(getByTestId("name").textContent).toBe("Alice");

    action(() => { store.name = "Bob"; })();
    expect(getByTestId("name").textContent).toBe("Bob");
  });

  it("cleanup on unmount releases observers", () => {
    const store = observable({ name: "Alice" });
    let observed = 0;
    let unobserved = 0;

    onBecomeObserved(store, "name", () => { observed++; });
    onBecomeUnobserved(store, "name", () => { unobserved++; });

    const Child = (props: { store: { name: string } }) =>
      <span>{props.store.name}</span>;

    const { unmount } = render(() => <Child store={store} />);
    expect(observed).toBe(1);
    expect(observerCount(store, "name")).toBe(1);

    unmount();
    expect(observerCount(store, "name")).toBe(0);
    expect(unobserved).toBeGreaterThanOrEqual(1);
  });

  it("switches subscriptions when a Solid prop changes without remounting", () => {
    const first = observable({ name: "Alice" });
    const second = observable({ name: "Bob" });
    const [store, setStore] = createSignal(first);
    const Child = (props: { store: typeof first }) => (
      <span data-testid="name">{props.store.name}</span>
    );

    const { getByTestId, unmount } = render(() => <Child store={store()} />);
    const label = getByTestId("name");
    expect(label.textContent).toBe("Alice");
    expect(observerCount(first, "name")).toBe(1);

    setStore(second);
    expect(label.textContent).toBe("Bob");
    expect(observerCount(first, "name")).toBe(0);
    expect(observerCount(second, "name")).toBe(1);

    action(() => { second.name = "Carol"; })();
    expect(label.textContent).toBe("Carol");
    unmount();
    expect(observerCount(second, "name")).toBe(0);
  });

  it("switching the prop via Show (disposes old, creates new)", () => {
    const storeA = observable({ name: "Alice" });
    const storeB = observable({ name: "Bob" });
    const [useA, setUseA] = createSignal(true);

    const Child = (props: { store: { name: string } }) =>
      <span data-testid="name">{props.store.name}</span>;

    // Using Show to properly dispose/recreate the Child component
    // when switching between observables
    const Parent = () => (
      <Show when={useA()} fallback={<Child store={storeB} />}>
        <Child store={storeA} />
      </Show>
    );

    const { getByTestId } = render(() => <Parent />);
    expect(getByTestId("name").textContent).toBe("Alice");
    expect(observerCount(storeA, "name")).toBe(1);
    expect(observerCount(storeB, "name")).toBe(0);

    // Switch to storeB — Child with storeA is disposed, Child with storeB is created
    setUseA(false);
    expect(getByTestId("name").textContent).toBe("Bob");
    expect(observerCount(storeA, "name")).toBe(0);
    expect(observerCount(storeB, "name")).toBe(1);

    // Mutate storeB — propagates to new Child
    action(() => { storeB.name = "Charlie"; })();
    expect(getByTestId("name").textContent).toBe("Charlie");

    // Mutate storeA — no effect, it's no longer tracked
    action(() => { storeA.name = "Zombie"; })();
    expect(getByTestId("name").textContent).toBe("Charlie");
    expect(observerCount(storeA, "name")).toBe(0);

    // Switch back to storeA — new Child with storeA
    setUseA(true);
    expect(getByTestId("name").textContent).toBe("Zombie");
    expect(observerCount(storeA, "name")).toBe(1);
    expect(observerCount(storeB, "name")).toBe(0);
  });

  it("tracks several fields on the same store", () => {
    const store = observable({ x: 1, y: 2 });

    const Child = (props: { store: { x: number; y: number } }) => (
      <span data-testid="v">
        {props.store.x}:{props.store.y}
      </span>
    );

    const { getByTestId } = render(() => <Child store={store} />);
    expect(getByTestId("v").textContent).toBe("1:2");

    action(() => { store.x = 10; })();
    expect(getByTestId("v").textContent).toBe("10:2");

    action(() => { store.y = 20; })();
    expect(getByTestId("v").textContent).toBe("10:20");

    expect(observerCount(store, "x")).toBe(1);
    expect(observerCount(store, "y")).toBe(1);
  });

  it("multiple children sharing same observable prop", () => {
    const sharedStore = observable({ value: 1 });

    const Child = (props: { store: { value: number }; id: string }) =>
      <span data-testid={props.id}>{props.store.value}</span>;

    const Parent = () => (
      <div>
        <Child store={sharedStore} id="c1" />
        <Child store={sharedStore} id="c2" />
      </div>
    );

    const { getByTestId, unmount } = render(() => <Parent />);
    expect(getByTestId("c1").textContent).toBe("1");
    expect(getByTestId("c2").textContent).toBe("1");
    expect(observerCount(sharedStore, "value")).toBe(2);

    // Mutation propagates to both children
    action(() => { sharedStore.value = 5; })();
    expect(getByTestId("c1").textContent).toBe("5");
    expect(getByTestId("c2").textContent).toBe("5");

    // Full cleanup on unmount
    unmount();
    expect(observerCount(sharedStore, "value")).toBe(0);
  });

  it("nested observable property through prop", () => {
    const store = observable({
      user: { profile: { name: "Alice", age: 30 } },
    });

    const Profile = (props: { user: { profile: { name: string; age: number } } }) => (
      <span data-testid="profile">
        {props.user.profile.name}:{props.user.profile.age}
      </span>
    );

    const { getByTestId } = render(() => <Profile user={store.user} />);
    expect(getByTestId("profile").textContent).toBe("Alice:30");

    // Mutate deeply nested property via prop
    action(() => { store.user.profile.name = "Bob"; })();
    expect(getByTestId("profile").textContent).toBe("Bob:30");

    action(() => { store.user.profile.age = 35; })();
    expect(getByTestId("profile").textContent).toBe("Bob:35");
  });

  it("tracks both a memo and direct reads through props", () => {
    const store = observable({ x: 1, y: 2 });

    const Child = (props: { store: { x: number; y: number } }) => {
      const x = createMemo(() => props.store.x);
      return (
        <span data-testid="v">
          {x()}:{props.store.y}
        </span>
      );
    };

    const { getByTestId } = render(() => <Child store={store} />);
    expect(getByTestId("v").textContent).toBe("1:2");
    expect(observerCount(store, "x")).toBe(1);
    expect(observerCount(store, "y")).toBeGreaterThan(0);

    action(() => { store.x = 10; })();
    expect(getByTestId("v").textContent).toBe("10:2");

    action(() => { store.y = 20; })();
    expect(getByTestId("v").textContent).toBe("10:20");
  });

  it("prop reference stays same object, mutation via action on items", () => {
    const store = observable({ items: [1, 2, 3], count: 0 });

    const Child = (props: { store: { items: number[]; count: number } }) => (
      <span data-testid="v">
        {props.store.items.length}:{props.store.count}
      </span>
    );

    const { getByTestId } = render(() => <Child store={store} />);
    expect(getByTestId("v").textContent).toBe("3:0");

    // Mutate items array (same object reference)
    action(() => { store.items.push(4); })();
    expect(getByTestId("v").textContent).toBe("4:0");

    // Mutate count
    action(() => { store.count = 5; })();
    expect(getByTestId("v").textContent).toBe("4:5");

    // Splice items
    action(() => { store.items.splice(1, 2); })();
    expect(getByTestId("v").textContent).toBe("2:5");
  });

  it("releases both a memo and a direct read of the same field", () => {
    const store = observable({ value: 10 });

    const Child = (props: { store: { value: number } }) => {
      const memo = createMemo(() => props.store.value);
      return (
        <span data-testid="v">
          {memo()}:{props.store.value}
        </span>
      );
    };

    const { unmount, getByTestId } = render(() => <Child store={store} />);
    expect(getByTestId("v").textContent).toBe("10:10");

    action(() => { store.value = 20; })();
    expect(getByTestId("v").textContent).toBe("20:20");

    expect(observerCount(store, "value")).toBeGreaterThan(1);

    // Full cleanup
    unmount();
    expect(observerCount(store, "value")).toBe(0);
  });
});

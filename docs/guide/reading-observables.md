# Reading Observables

SolidJS component bodies run **once**. Values captured outside JSX or Solid reactive primitives are not tracked and will go stale.

## Correct patterns

```tsx
// ✅ Reactive — expression lives in JSX
function Good() {
  return <div>{store.count}</div>;
}

// ✅ Also fine — Solid computation
function AlsoGood() {
  createEffect(() => {
    console.log(store.count);
  });
  return null;
}
```

## Incorrect pattern

```tsx
// ❌ Stale — body runs once
function Bad() {
  const n = store.count;
  return <div>{n}</div>;
}
```

## Rule of thumb

Read MobX observables:

- inside JSX expressions, or
- inside Solid reactive primitives (`createEffect`, `createMemo`, …)

Do not read them once in the component body and reuse the snapshot later unless that is intentional.

## Migrating from `obs()` {#migrating-from-obs}

Version 1.0 removes `obs()`. Call [`enableObservableTracking()`](/api/enable-observable-tracking) once at the app entry point before rendering. Remove the `obs` import and read the observable in JSX.

```diff
 function Counter() {
-  const count = obs(() => store.count);
-  return <div>{count()}</div>;
+  return <div>{store.count}</div>;
 }
```

If a consumer needs an accessor, pass `() => store.count`. To cache a derived value, use Solid's `createMemo` inside the component.

```tsx
import { createMemo } from "solid-js";

function Counter() {
  const doubled = createMemo(() => store.count * 2);
  return <div>{doubled()}</div>;
}
```

By default, `createMemo` skips updates when the result stays equal. If you relied on `obs()` notifying consumers on every re-evaluation, set `equals` to `false`.

| Solid version | Memo that notifies on every re-evaluation |
| --- | --- |
| 1.x | `createMemo(read, undefined, { equals: false })` |
| 2.x | `createMemo(read, { equals: false })` |

Solid releases a component's subscriptions on unmount. Avoid calling [`disableObservableTracking()`](/api/disable-observable-tracking) in component cleanup. It stops MobX updates for **all Solid roots** sharing the same global object. After re-enabling, each computation resubscribes only when Solid runs it again.

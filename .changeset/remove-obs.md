---
"mobx-solid": minor
---

Remove the deprecated `obs()` export. Call `enableObservableTracking()` once before rendering, then read MobX observables directly in JSX. Use Solid's `createMemo` when you need a cached accessor.

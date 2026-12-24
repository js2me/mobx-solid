# How It Works

SolidJS exposes `enableExternalSource(factory, untrack)` as the official hook for integrating external reactive systems. **mobx-solid** uses it to keep MobX and Solid in sync.

## Bridge overview

1. `enableObservableTracking()` registers a factory that tracks SolidJS computations with a MobX `Reaction`.
2. The reaction’s `track` method runs the computation inside MobX’s tracking context.
3. When a MobX observable changes, the reaction calls Solid’s `trigger`, so the computation re-evaluates.
4. When a Solid scope is disposed, its subscribed reaction is disposed as well.

A computation that reads only Solid signals can share an idle reaction with subsequent computations. After a successful first run with an empty MobX dependency list, the bridge clears the Solid callback and keeps at most one such reaction for reuse. A signal update still runs the computation under MobX tracking, so it can start observing a store later. If the MobX build hides the dependency list, the bridge keeps a dedicated reaction.

```
MobX observable changes
        │
        ▼
  MobX Reaction ──trigger──▶ Solid re-evaluates computation
        │
        ▼
  MobX re-tracks dependencies on the next run
```

## What gets tracked

After `enableObservableTracking()`:

- Solid computations (`createEffect`, `createMemo`, `createComputed`, `createRenderEffect`) and JSX expressions track MobX observables automatically
- Affected Solid computations re-run when those observables change
- MobX reactions are cleaned up when Solid scopes dispose

No HOC or wrapper components are required — read MobX state directly where Solid is reactive.

## Cleanup

Disposal is paired: Solid owns the lifetime of each computation, and the bridge disposes the matching MobX `Reaction` when that computation goes away. You do not need to call MobX `dispose` yourself for these bridged reactions.

## Turning the bridge off

[`disableObservableTracking()`](/api/disable-observable-tracking) flips the bridge inert without unregistering it — SolidJS has no API to remove an external source:

- every live bridged `Reaction` is disposed, so observables release their Solid-side observers;
- computations keep reading current MobX values, but those reads no longer subscribe — MobX changes cause no further updates.

Call `enableObservableTracking()` again to resume; computations re-subscribe on their next run.

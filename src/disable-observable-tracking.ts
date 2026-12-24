import { getTrackingState } from "./internals";

/**
 * Disables MobX observable tracking inside SolidJS reactive computations.
 *
 * [**Documentation**](https://js2me.github.io/mobx-solid/api/disable-observable-tracking)
 */
export const disableObservableTracking = () => {
  const state = getTrackingState();

  if (!state.enabled) return;

  state.enabled = false;

  // A first pass still in progress must not register after a disable/enable cycle.
  const active = state.reactions;
  state.reactions = new Set();
  active.forEach((disposeReaction) => disposeReaction());
};

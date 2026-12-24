import { Reaction, untracked as mobxUntracked } from "mobx";
import { enableExternalSource } from "solid-js";
import { reactionName, getTrackingState } from "./internals";

type ExternalSource = {
  track: (value: unknown) => unknown;
  dispose: () => void;
};

// Keep at most one unused tracker. Its callback must never retain a Solid owner.
class Tracker extends Reaction {
  declare trigger?: VoidFunction;

  constructor() {
    super(reactionName, () => this.trigger!());
  }
}

let spare: Tracker | undefined;

const externalSourceFactory = (
  fn: ExternalSource["track"],
  trigger: VoidFunction,
): ExternalSource => {
  const state = getTrackingState();
  // Lazy: disable() disposes live reactions — a re-run after re-enable must subscribe afresh.
  let reaction: Tracker | undefined;

  const disposeReaction = () => {
    if (reaction) {
      state.reactions.delete(disposeReaction);
      reaction.dispose();
      reaction = undefined;
    }
  };

  return {
    track: (value) => {
      // Bridge disabled — read MobX state as plain values, subscribing nothing.
      if (!state.enabled) return fn(value);
      const pending = !reaction && state.reactions;
      if (!reaction) {
        // Take it out before calling user code, which may create nested computations.
        reaction = spare ?? new Tracker();
        spare = undefined;
        reaction.trigger = trigger;
      }
      const current = reaction;
      let result: unknown;
      // MobX can swallow a callback error, so check both returns before reuse.
      // If a build mangles observing_, keep the dedicated tracker.
      let callbackCompleted = false;
      let trackCompleted = false;
      try {
        current.track(() => {
          result = fn(value);
          callbackCompleted = true;
        });
        trackCompleted = true;
        return result;
      } finally {
        // A rethrowing MobX error handler can leave dependencies bound.
        if (pending && current === reaction) {
          if (pending !== state.reactions) {
            disposeReaction();
          } else if (
            trackCompleted && callbackCompleted &&
            current.observing_ && current.observing_.length === 0
          ) {
            current.trigger = undefined;
            reaction = undefined;
            spare = current;
          } else {
            pending.add(disposeReaction);
          }
        }
      }
    },
    dispose: disposeReaction,
  };
};
// Solid 1 invokes the arg as factory, Solid 2 destructures { factory, untrack } — one callable covers both.
externalSourceFactory.factory = externalSourceFactory;
externalSourceFactory.untrack = mobxUntracked;

/**
 * Enables MobX observable tracking inside SolidJS reactive computations.
 *
 * [**Documentation**](https://js2me.github.io/mobx-solid/api/enable-observable-tracking)
 */
export const enableObservableTracking = () => {
  const state = getTrackingState();

  if (state.enabled) return;

  state.enabled = true;

  if (state.registered) return;

  state.registered = true;

  (enableExternalSource as unknown as (
    arg: typeof externalSourceFactory,
    untrack: typeof mobxUntracked,
  ) => void)(externalSourceFactory, mobxUntracked);
}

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
      let result: unknown;
      let completed = false;
      const current = reaction;
      current.track(() => {
        result = fn(value);
        completed = true;
      });
      // Only recycle a first pass with no subscriptions. A later Solid update
      // may take a different branch, so we must still track it. Some MobX
      // builds mangle observing_, in which case keep the dedicated reaction.
      if (pending && current === reaction) {
        if (pending !== state.reactions) {
          disposeReaction();
        } else if (completed && current.observing_?.length === 0) {
          current.trigger = undefined;
          reaction = undefined;
          spare = current;
        } else {
          pending.add(disposeReaction);
        }
      }
      return result;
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

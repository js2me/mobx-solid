// Resolve through the package exports so this checks the built declarations.
import { enableObservableTracking, disableObservableTracking } from "mobx-solid";

enableObservableTracking();
disableObservableTracking();

// @ts-expect-error Tracking takes no arguments.
enableObservableTracking("unexpected");
// @ts-expect-error Disabling tracking takes no arguments.
disableObservableTracking("unexpected");
// @ts-expect-error Enabling tracking returns void.
export const dispose: () => void = enableObservableTracking();

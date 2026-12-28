import { afterEach, expect, it } from "vitest";
import { action, observable } from "mobx";
import { cleanup, render } from "@solidjs/testing-library";
import * as bindings from "../../src";
import { observerCount } from "../basic/helpers";

afterEach(cleanup);

it("exports only the tracking controls", () => {
  expect(Object.keys(bindings).sort()).toEqual([
    "disableObservableTracking",
    "enableObservableTracking",
  ]);
});

it("leaves JSX reads untracked until tracking is enabled", () => {
  const store = observable({ count: 0 });
  const { getByTestId } = render(() => <span data-testid="count">{store.count}</span>);

  expect(getByTestId("count").textContent).toBe("0");
  expect(observerCount(store, "count")).toBe(0);

  action(() => { store.count = 7; })();
  expect(getByTestId("count").textContent).toBe("0");
});

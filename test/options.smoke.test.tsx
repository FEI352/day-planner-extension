// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import OptionsApp from "../src/options/OptionsApp";

declare global {
  // eslint-disable-next-line no-var
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

describe("options surface", () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    document.body.innerHTML = "";
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("renders the three data sources and the local note editor", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(createElement(OptionsApp));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });

    expect(container.querySelectorAll(".op-mode")).toHaveLength(3);
    expect(container.querySelector(".op-editor")).not.toBeNull();
    expect(container.querySelectorAll(".op-card").length).toBeGreaterThanOrEqual(5);

    await act(async () => {
      root.unmount();
    });
  });
});

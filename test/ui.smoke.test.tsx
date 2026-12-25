// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import OptionsApp from "../src/options/OptionsApp";
import SidePanelApp from "../src/sidepanel/SidePanelApp";

declare global {
  // eslint-disable-next-line no-var
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

async function flush(ms = 60): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

describe("rendered surfaces", () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    document.body.innerHTML = "";
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("renders the side panel shell, rail and timeline", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(createElement(SidePanelApp));
    });
    await flush();

    expect(container.querySelector(".dp-shell")).not.toBeNull();
    expect(container.querySelectorAll(".dp-rail-btn")).toHaveLength(7);
    expect(container.querySelector(".dp-axis")).not.toBeNull();
    expect(container.querySelectorAll(".dp-card").length).toBeGreaterThan(0);
    expect(container.querySelector(".dp-now")).not.toBeNull();
    expect(container.querySelector(".dp-brand-title")?.textContent?.trim().length).toBeGreaterThan(0);
    expect(container.textContent).not.toContain("{time}");

    await act(async () => {
      root.unmount();
    });
  });

  it("renders the options page with the three data sources", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(createElement(OptionsApp));
    });
    await flush();

    expect(container.querySelectorAll(".op-mode")).toHaveLength(3);
    expect(container.querySelector(".op-editor")).not.toBeNull();
    expect(container.querySelectorAll(".op-card").length).toBeGreaterThanOrEqual(5);
    expect(container.querySelector(".op-brand-text h1")?.textContent?.trim().length).toBeGreaterThan(0);

    await act(async () => {
      root.unmount();
    });
  });
});

// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import OptionsApp from "../src/options/OptionsApp";
import { saveSettings } from "../src/shared/storage";
import pkg from "../package.json";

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

  it("shows the live extension version instead of a hardcoded badge", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(createElement(OptionsApp));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });
    expect(container.textContent).toContain(`v${pkg.version}`);
    expect(container.textContent).not.toContain("v0.1.0");
    await act(async () => {
      root.unmount();
    });
  });

  it("warns when the vault looks like a folder path and the template lacks the date token", async () => {
    await saveSettings({
      mode: "fastnotesync",
      fnsVault: "notes/journal/dailynotes",
      fnsNotePath: "notes/dailynotes.md",
    });
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(createElement(OptionsApp));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });
    expect(container.textContent).toContain("Vault 通常是一个名称");
    expect(container.textContent).toContain("路径模板必须包含");
    await act(async () => {
      root.unmount();
    });
  });
});

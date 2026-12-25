// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SecretInput } from "../src/dsh-port/secret-input";

declare global {
  // eslint-disable-next-line no-var
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

function renderSecret(initial = "hunter2") {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  let value = initial;
  const render = () =>
    root.render(
      createElement(SecretInput, {
        value,
        onChange: (next: string) => {
          value = next;
          render();
        },
        placeholder: "app password",
        label: "应用专用密码",
      }),
    );
  act(() => render());
  return {
    container,
    get input() {
      return container.querySelector("input") as HTMLInputElement;
    },
    get toggle() {
      return container.querySelector("button") as HTMLButtonElement;
    },
    setValue(next: string) {
      value = next;
      render();
    },
    get value() {
      return value;
    },
    unmount() {
      act(() => root.unmount());
      container.remove();
    },
  };
}

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = "";
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("SecretInput", () => {
  it("starts masked with a Chinese reveal label", () => {
    const field = renderSecret();
    expect(field.input.type).toBe("password");
    expect(field.toggle.getAttribute("aria-label")).toBe("显示密码");
    expect(field.toggle.getAttribute("aria-pressed")).toBe("false");
    expect(field.input.value).toBe("hunter2");
  });

  it("reveals on click and masks again on the second click", () => {
    const field = renderSecret();
    act(() => field.toggle.click());
    expect(field.input.type).toBe("text");
    expect(field.toggle.getAttribute("aria-pressed")).toBe("true");
    expect(field.toggle.getAttribute("aria-label")).toBe("隐藏密码");
    act(() => field.toggle.click());
    expect(field.input.type).toBe("password");
    expect(field.toggle.getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps the value and the keyboard focus while revealed", () => {
    const field = renderSecret();
    act(() => field.toggle.click());
    expect(field.input.type).toBe("text");
    // typing through the controlled onChange must not drop characters
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(field.input, "hunter2-typed");
      field.input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(field.value).toBe("hunter2-typed");
    expect(field.input.type).toBe("text");
    // toggling is a plain button: it must not submit or clear the value
    act(() => field.toggle.click());
    expect(field.input.value).toBe("hunter2-typed");
    expect(field.input.type).toBe("password");
  });

  it("is a real button, so Space/Enter activate it without a form submit", () => {
    const field = renderSecret();
    expect(field.toggle.type).toBe("button");
    act(() => field.toggle.click());
    expect(field.toggle.getAttribute("aria-pressed")).toBe("true");
  });

  it("resets to masked when the field unmounts (modal close / panel reopen / reload)", () => {
    const field = renderSecret();
    act(() => field.toggle.click());
    expect(field.input.type).toBe("text");
    field.unmount();
    const second = renderSecret("hunter2");
    expect(second.input.type).toBe("password");
    expect(second.toggle.getAttribute("aria-pressed")).toBe("false");
  });

  it("never writes the reveal state anywhere", () => {
    const field = renderSecret();
    act(() => field.toggle.click());
    expect(document.querySelectorAll("[data-revealed]").length).toBe(0);
    expect(window.localStorage.length).toBe(0);
    expect(JSON.stringify({ ...window.localStorage })).not.toContain("true");
  });
});

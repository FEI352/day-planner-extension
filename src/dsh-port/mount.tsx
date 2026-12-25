import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { bridgeEvents, installApiBridge } from "./api-bridge";
import { DayPlannerBody, DICT, injectStyles } from "./client";

type UiLanguage = "zh" | "en";

export interface MountOptions {
  language: UiLanguage;
  dark: boolean;
  onError?: (error: Error) => void;
}

function makeTranslator(lang: UiLanguage) {
  const table = (DICT as unknown as Record<string, Record<string, string>>)[lang] ?? {};
  return (key: string, vars?: Record<string, string | number>): string => {
    const template = table[key] ?? key;
    if (!vars) return template;
    return template.replace(/\{([A-Za-z0-9_]+)\}/g, (match, name: string) =>
      name in vars ? String(vars[name]) : match,
    );
  };
}

/** Harness `sidebarRight` tab contract, reduced to what DayPlannerBody reads. */
function makeUseTabInfo() {
  const commands: { refresh?: () => void } = {};
  return () => ({
    tab: {
      id: "day-planner-panel",
      title: "Day Planner",
      visible: true,
      actions: {
        bindCommands: (next: { refresh?: () => void }) => {
          Object.assign(commands, next);
          return () => {
            delete commands.refresh;
          };
        },
      },
    },
  });
}

class HostErrorBoundary extends Component<{ children: ReactNode; onError?: (error: Error) => void }, { error: Error | null }> {
  constructor(props: { children: ReactNode; onError?: (error: Error) => void }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error);
    console.error("[day-planner] render failed", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 16, font: "13px/1.5 system-ui, sans-serif", color: "#b42318" }}>
          <strong>Day Planner failed to render</strong>
          <pre style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>{this.state.error.message}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Thin host banner: the ported client only shows a 3.6s toast, which is easy to
 * miss when a remote data source is misconfigured. This strip stays until the
 * next successful request, without touching the Day Planner layout itself.
 */
function BridgeBanner() {
  const [state, setState] = useState<{ kind: "error" | "warning"; text: string } | null>(null);
  useEffect(() => {
    const onError = (event: Event): void => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setState({ kind: "error", text: detail });
    };
    const onWarning = (event: Event): void => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setState({ kind: "warning", text: detail });
    };
    const onOk = (): void => setState(null);
    bridgeEvents.addEventListener("dp:error", onError);
    bridgeEvents.addEventListener("dp:warning", onWarning);
    bridgeEvents.addEventListener("dp:ok", onOk);
    return () => {
      bridgeEvents.removeEventListener("dp:error", onError);
      bridgeEvents.removeEventListener("dp:warning", onWarning);
      bridgeEvents.removeEventListener("dp:ok", onOk);
    };
  }, []);
  if (!state) return null;
  const message = state.text;
  const zh = !navigator.language || navigator.language.toLowerCase().startsWith("zh");
  const openSettings = (): void => {
    try {
      void chrome.runtime.openOptionsPage();
    } catch {
      /* ignore */
    }
  };
  return (
    <div className={`dp-host-banner ${state.kind === "warning" ? "is-warning" : ""}`} role="alert">
      <span className="dp-host-banner-text">{message}</span>
      <button type="button" className="dp-host-banner-btn" onClick={openSettings}>
        {zh ? "设置" : "Settings"}
      </button>
      <button type="button" className="dp-host-banner-close" aria-label="dismiss" onClick={() => setState(null)}>
        ×
      </button>
    </div>
  );
}

/** Mirror the extension theme onto the two switches the ported client reads. */
export function applyHostTheme(dark: boolean): void {
  document.body.toggleAttribute("data-ds-dark-theme", dark);
  document.documentElement.dataset.dsTheme = dark ? "dark" : "light";
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

/**
 * Mount the real `DayPlannerBody` into a DOM node.
 * The fetch bridge must be installed first: the component loads its plan in the
 * very first effect.
 */
export function mountDayPlanner(container: HTMLElement, options: MountOptions): Root {
  applyHostTheme(options.dark);
  injectStyles();
  installApiBridge();
  const t = makeTranslator(options.language);
  const useTabInfo = makeUseTabInfo();
  const root = createRoot(container);
  root.render(
    <HostErrorBoundary onError={options.onError}>
      <div className="dp-shell-host">
        <BridgeBanner />
        <div className="dp-shell-body">
          <DayPlannerBody useTabInfo={useTabInfo} t={t} />
        </div>
      </div>
    </HostErrorBoundary>,
  );
  return root;
}

export { DICT };

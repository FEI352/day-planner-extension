import { Component, type ErrorInfo, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { installApiBridge } from "./api-bridge";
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
      <DayPlannerBody useTabInfo={useTabInfo} t={t} />
    </HostErrorBoundary>,
  );
  return root;
}

export { DICT };

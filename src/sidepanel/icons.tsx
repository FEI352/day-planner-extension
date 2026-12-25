import type { ReactNode } from "react";

export type IconName =
  | "calendar"
  | "timeline"
  | "list"
  | "plus"
  | "settings"
  | "refresh"
  | "chevronLeft"
  | "chevronRight"
  | "close"
  | "search"
  | "clock"
  | "check"
  | "play"
  | "forward"
  | "sortClock"
  | "sortEstimate"
  | "palette"
  | "external"
  | "eye"
  | "eyeOff"
  | "download"
  | "upload"
  | "trash"
  | "tag"
  | "sparkles";

const PATHS: Record<IconName, ReactNode> = {
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="4" />
      <path d="M8 3v4M16 3v4M3 10h18" />
      <path d="m9 15 2 2 4-4" />
    </>
  ),
  timeline: (
    <>
      <path d="M6 3v18" />
      <circle cx="6" cy="7" r="1.6" />
      <circle cx="6" cy="14" r="1.6" />
      <path d="M11 7h9M11 14h7M11 20h5" />
    </>
  ),
  list: <path d="M8 6h13M8 12h13M8 18h9M3.5 6h.01M3.5 12h.01M3.5 18h.01" />,
  plus: <path d="M12 5v14M5 12h14" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.56V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6 1.7 1.7 0 0 0 10 3V3a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9v.1a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-2.6 6.4" />
      <path d="M20 4v7h-7" />
    </>
  ),
  chevronLeft: <path d="m14 6-6 6 6 6" />,
  chevronRight: <path d="m10 6 6 6-6 6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  check: <path d="m4 12.5 5 5L20 6.5" />,
  play: <path d="M8 5.5v13l10-6.5-10-6.5z" />,
  forward: <path d="M4 6.5v11l7.5-5.5L4 6.5zM13 6.5v11L21 12l-8-5.5z" />,
  sortClock: (
    <>
      <path d="M4 6h10M4 12h7M4 18h4" />
      <circle cx="17" cy="15" r="4" />
      <path d="M17 13.2V15l1.4 1" />
    </>
  ),
  sortEstimate: (
    <>
      <path d="M4 18h6M4 12h9M4 6h12" />
      <path d="M17 15v6M17 15l2.5 2.5" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.8 0-1.4-1.3-1.7-1.3-2.9 0-.9.7-1.6 1.7-1.6H16a5 5 0 0 0 5-5C21 6.4 17 3 12 3z" />
      <circle cx="8" cy="10" r="1" />
      <circle cx="12" cy="7.5" r="1" />
      <circle cx="7" cy="14" r="1" />
    </>
  ),
  external: (
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M2 2l20 20" />
      <path d="M6.7 6.7A10.9 10.9 0 0 0 2.5 12S6 18.5 12 18.5a10.7 10.7 0 0 0 4.3-.9" />
      <path d="M9.9 5.8A10.6 10.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a18 18 0 0 1-3 4" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
  download: <path d="M12 4v11m0 0 4-4m-4 4-4-4M4 19h16" />,
  upload: <path d="M12 20V9m0 0 4 4m-4-4-4 4M4 5h16" />,
  trash: (
    <>
      <path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" />
      <path d="M10 11v5M14 11v5" />
    </>
  ),
  tag: (
    <>
      <path d="M20 12.5 12.5 20 4 11.5V4h7.5z" />
      <circle cx="8.2" cy="8.2" r="1.3" />
    </>
  ),
  sparkles: (
    <>
      <path d="M12 3.5 13.7 9l5.3 1.7-5.3 1.8L12 18l-1.7-5.5L5 10.7 10.3 9z" />
      <path d="M18.5 16.5l.7 2.1 2.3.9-2.3.8-.7 2.2-.7-2.2-2.3-.8 2.3-.9z" />
    </>
  ),
};

export function Icon({
  name,
  size = 16,
  className,
  filled = false,
}: {
  name: IconName;
  size?: number;
  className?: string;
  filled?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

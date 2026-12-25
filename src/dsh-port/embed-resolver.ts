/**
 * Cross-file block-embed resolver for standalone modes.
 *
 * The Harness server resolves `![[YYYY-MM-DD#^anchor]]` against the vault before
 * the payload leaves the backend. Local / FastNoteSync modes have no vault, so
 * this module performs the same substitution using the active note source:
 *   - find every `[[target#^anchor]]` / `![[target]]` / `[[target|label]]`
 *   - load the target daily note (already cached by the caller's loader)
 *   - locate the line containing `^anchor`, strip task syntax + anchors
 *   - substitute the clean text, keeping a small date chip affordance
 *   - degrade to `12-22 · 未找到引用` (never raw brackets or ^cal-…)
 */
import { escapeHtml, normalizePlainSpacing } from "./server-core";

export interface ResolvedText {
  html: string;
  plain: string;
}

export type NoteLoader = (date: string) => Promise<string | null>;

const EMBED_OR_LINK = /(!?)\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g;

function shortDate(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return m ? `${m[2]}-${m[3]}` : date;
}

/** Strip Obsidian task/audit syntax from a referenced line. */
export function cleanEmbeddedLine(line: string): string {
  let text = String(line || "");
  text = text.replace(/<!--[\s\S]*?-->/g, "");
  text = text.replace(/^\s*[-*+]\s*\[.\]\s*/, "");
  text = text.replace(/^\s*(?:TODO|DOING|DONE)\s+/i, "");
  text = text.replace(/^\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s*/, "");
  text = text.replace(/^(?:TODO|DOING|DONE)\s+/i, "");
  text = text.replace(/^\s*(?:STARTED|CLOSED):\s*\[[^\]]*\]\s*$/i, "");
  text = text.replace(/<su[bp]>[\s\S]*?<\/su[bp]>/gi, " ");
  text = text.replace(/(?:\s+\^[A-Za-z0-9_-]+)+\s*$/, "");
  text = text.replace(/!?\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_m, target: string, label?: string) => {
    const short = String(target).split("#")[0].trim();
    return label && label.trim() ? label.trim() : short;
  });
  return normalizePlainSpacing(text);
}

export interface EmbedResolverOptions {
  currentDate: string;
  loadNote: NoteLoader;
  /** Max nested embed hops. */
  maxDepth?: number;
}

export interface EmbedResolver {
  /** Returns null when the line contains no embed/link worth rewriting. */
  resolveLine: (lineText: string, currentDateOverride?: string) => Promise<ResolvedText | null>;
  stats: { fetches: number; cacheHits: number };
}

export function createEmbedResolver(options: EmbedResolverOptions): EmbedResolver {
  const { currentDate, loadNote } = options;
  const maxDepth = options.maxDepth ?? 3;
  const stats = { fetches: 0, cacheHits: 0 };
  const lineCache = new Map<string, { contentHash: string; line: string | null }>();
  const contentCache = new Map<string, { content: string; hash: string } | null>();

  async function loadTarget(date: string): Promise<{ content: string; hash: string } | null> {
    if (contentCache.has(date)) {
      stats.cacheHits += 1;
      return contentCache.get(date) ?? null;
    }
    stats.fetches += 1;
    const content = await loadNote(date);
    if (content === null) {
      contentCache.set(date, null);
      return null;
    }
    const hash = `${content.length}:${content.slice(0, 64)}:${content.slice(-64)}`;
    const entry = { content, hash };
    contentCache.set(date, entry);
    return entry;
  }

  async function findAnchorLine(date: string, anchor: string): Promise<string | null> {
    const target = await loadTarget(date);
    if (!target) return null;
    const cacheKey = `${date}#^${anchor}`;
    const cached = lineCache.get(cacheKey);
    if (cached && cached.contentHash === target.hash) {
      stats.cacheHits += 1;
      return cached.line;
    }
    let found: string | null = null;
    for (const raw of target.content.split(/\r?\n/)) {
      const match = new RegExp(`(?<!#)\\^${anchor}(?:\\s|$)`).test(raw.trimEnd());
      if (match) {
        found = raw;
        break;
      }
    }
    lineCache.set(cacheKey, { contentHash: target.hash, line: found });
    return found;
  }

  async function resolveText(text: string, depth: number, seen: Set<string>, currentDate2: string): Promise<string> {
    if (depth > maxDepth) return text;
    let out = "";
    let cursor = 0;
    const re = new RegExp(EMBED_OR_LINK.source, "g");
    let match = re.exec(text);
    while (match !== null) {
      const index = match.index ?? 0;
      out += text.slice(cursor, index);
      const alias = match[3]?.trim();
      const rawTarget = match[2].trim();
      const hashIdx = rawTarget.indexOf("#");
      const targetDate = (hashIdx === -1 ? rawTarget : rawTarget.slice(0, hashIdx)).trim();
      const anchor = hashIdx === -1 ? "" : rawTarget.slice(hashIdx).replace(/^#\^?/, "").trim();
      const date = targetDate || currentDate2;
      const cycleKey = `${date}#^${anchor}`;

      let replacement: string | null = null;
      if (anchor && !seen.has(cycleKey)) {
        const line = await findAnchorLine(date, anchor);
        if (line !== null) {
          seen.add(cycleKey);
          replacement = await resolveText(cleanEmbeddedLine(line), depth + 1, seen, currentDate2);
        }
      }
      if (replacement === null || replacement.trim() === "") {
        replacement = alias && alias.length > 0 ? alias : `${shortDate(date)} · 未找到引用`;
      }
      out += replacement;
      cursor = index + match[0].length;
      match = re.exec(text);
    }
    out += text.slice(cursor);
    return out;
  }

  return {
    stats,
    async resolveLine(lineText: string, currentDateOverride?: string): Promise<ResolvedText | null> {
      if (!/!?\[\[[^\]]+\]\]/.test(lineText)) return null;
      const resolved = await resolveText(lineText, 0, new Set(), currentDateOverride ?? currentDate);
      if (resolved === lineText) return null;
      const plain = normalizePlainSpacing(resolved).replace(/^\s*[-*+]\s*\[.\]\s*/, "");
      const dateMatch = /\[\[(\d{4}-\d{2}-\d{2})/.exec(lineText);
      const dateChip = dateMatch ? `<span class="dp-embed-date">${escapeHtml(shortDate(dateMatch[1]))}</span> ` : "";
      const html = `${dateChip}<span class="dp-embed-resolved">${escapeHtml(plain)}</span>`;
      return { html, plain };
    },
  };
}

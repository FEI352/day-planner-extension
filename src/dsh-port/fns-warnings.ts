/**
 * Small, testable validation helpers for the FastNoteSync form.
 * The options page renders a hint only when one of these flags is true.
 */
export interface FnsConfigWarnings {
  /** A vault is a single name (`obsidian`), not a folder path. */
  vaultLooksLikePath: boolean;
  /** The daily-note template must be able to produce a dated filename. */
  templateMissingDateToken: boolean;
}

export function fnsConfigWarnings(input: { vault: string; notePath: string }): FnsConfigWarnings {
  const vault = String(input.vault ?? "").trim();
  const template = String(input.notePath ?? "").trim();
  return {
    vaultLooksLikePath: vault.includes("/") || vault.includes("\\"),
    templateMissingDateToken: !/\{\{\s*YYYY-MM-DD\s*\}\}/i.test(template),
  };
}

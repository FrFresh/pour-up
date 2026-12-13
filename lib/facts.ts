/**
 * Drafts come back with bracketed placeholders for anything the intake did
 * not supply, e.g. [OWNER NAME] or [NPU LETTER, e.g. NPU-D]. We ask for each
 * one once, then reuse the answer in every other draft.
 */
export type Facts = Record<string, string>;

export type Blank = {
  /** The literal bracketed token as it appears in the text. */
  token: string;
  /** Stable key: the part before any comma or example, uppercased. */
  key: string;
  /** The "e.g. NPU-D" part, when the model supplied one. */
  hint: string | null;
};

const TOKEN = /\[([^\]\n]{2,80})\]/g;

function keyOf(content: string) {
  return content.split(/[,(]/)[0].trim().toUpperCase();
}

/** Distinct placeholders in a draft, in the order they first appear. */
export function blanksIn(text: string): Blank[] {
  const seen = new Set<string>();
  const out: Blank[] = [];
  for (const m of text.matchAll(TOKEN)) {
    const content = m[1];
    // Skip footnote markers and anything without a word in it.
    if (!/[A-Za-z]/.test(content)) continue;
    if (!/[A-Z]/.test(content)) continue;
    const key = keyOf(content);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const rest = content.slice(key.length).replace(/^[,\s]+/, "").trim();
    out.push({ token: m[0], key, hint: rest || null });
  }
  return out;
}

/** Replace every placeholder whose key we have an answer for. */
export function applyFacts(text: string, facts: Facts): string {
  return text.replace(TOKEN, (token, content: string) => {
    const value = facts[keyOf(content)];
    return value && value.trim() ? value.trim() : token;
  });
}

/** Which blanks in this text are still unanswered. */
export function openBlanks(text: string, facts: Facts): Blank[] {
  return blanksIn(text).filter((b) => !facts[b.key]?.trim());
}

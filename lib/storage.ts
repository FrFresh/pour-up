import type { Facts } from "./facts";
import type { Intake, ResearchResult, TaskStateMap } from "./types";

const KEY = "pourup.session";

/**
 * Bump whenever the research or task shape changes. A stored session from an
 * older shape is discarded rather than rendered, because half-matching data
 * crashes the checklist instead of degrading.
 */
const VERSION = 4;

export type PersistedSession = {
  version: number;
  savedAt: string;
  intake: Intake;
  result: ResearchResult | null;
  taskState: TaskStateMap;
  facts: Facts;
};

/** Does this look like the shape the current UI renders? */
function looksCurrent(result: unknown): result is ResearchResult {
  if (!result || typeof result !== "object") return false;
  const r = result as ResearchResult;
  if (!Array.isArray(r.steps) || r.steps.length === 0) return false;
  const step = r.steps[0];
  return (
    typeof step?.title === "string" &&
    typeof step?.outcome === "string" &&
    Array.isArray(step?.tasks)
  );
}

export function loadSession(): PersistedSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedSession;
    if (parsed?.version !== VERSION) {
      clearSession();
      return null;
    }
    if (parsed.result !== null && !looksCurrent(parsed.result)) {
      clearSession();
      return null;
    }
    return parsed;
  } catch {
    // Private mode, quota, or corrupt JSON — start clean rather than throw.
    return null;
  }
}

export function saveSession(
  session: Omit<PersistedSession, "version" | "savedAt">,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({ ...session, version: VERSION, savedAt: new Date().toISOString() }),
    );
  } catch {
    // Out of quota or storage blocked: the app still works, it just forgets.
  }
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* nothing to do */
  }
}

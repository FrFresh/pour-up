"use client";

import { useEffect, useRef, useState } from "react";
import CheckSheet from "@/components/CheckSheet";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import IntakeForm from "@/components/IntakeForm";
import NpuLetter from "@/components/NpuLetter";
import PacketPanel from "@/components/PacketPanel";
import PrintingCheck from "@/components/PrintingCheck";
import ShakerLoader from "@/components/ShakerLoader";
import { applyFacts, type Facts } from "@/lib/facts";
import { packetCounts, packetItems } from "@/lib/packet";
import { clearSession, loadSession, saveSession } from "@/lib/storage";
import {
  EMPTY_INTAKE,
  type Intake,
  type ResearchResult,
  type TaskStateMap,
} from "@/lib/types";

type View = "intake" | "printing" | "check" | "letter";

/** Error pages are HTML, not JSON — never let that surface as a parse error. */
async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    return JSON.parse(await res.text());
  } catch {
    return null;
  }
}

export default function Home() {
  const [view, setView] = useState<View>("intake");
  const [intake, setIntake] = useState<Intake>(EMPTY_INTAKE);
  const [result, setResult] = useState<ResearchResult | null>(null);
  const [taskState, setTaskState] = useState<TaskStateMap>({});
  // Facts the applicant supplied once. Reused by every later draft.
  const [facts, setFacts] = useState<Facts>({});
  // Nothing is written until the stored session has been read back, or the
  // first render would overwrite it with empty state.
  const [hydrated, setHydrated] = useState(false);
  const [restoredAt, setRestoredAt] = useState<string | null>(null);

  /*
   * localStorage cannot be read during SSR, so the restore has to happen
   * after mount — a lazy initializer would make the server and client render
   * different trees. This runs once, on mount, and never again.
   */
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const saved = loadSession();
    if (saved) {
      setIntake(saved.intake);
      setResult(saved.result);
      setTaskState(saved.taskState ?? {});
      setFacts(saved.facts ?? {});
      if (saved.result) setView("check");
      setRestoredAt(saved.savedAt);
    }
    setHydrated(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      // No checklist means nothing worth keeping — and it means "Start over"
      // genuinely clears storage instead of rewriting an empty session.
      if (!result) clearSession();
      else saveSession({ intake, result, taskState, facts });
    }, 400);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [hydrated, intake, result, taskState, facts]);
  const [letter, setLetter] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function research() {
    setView("printing");
    setError(null);
    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(intake),
      });
      const json = await readJson(res);
      if (!res.ok) {
        throw new Error(
          typeof json?.error === "string"
            ? json.error
            : `Research failed (HTTP ${res.status}).`,
        );
      }
      if (!json) throw new Error("The server returned an unreadable response.");
      const result = json as unknown as ResearchResult;
      console.log("[research]", result);
      setResult(result);
      setTaskState({});
      setView("check");
    } catch (err) {
      console.error("[research] failed:", err);
      setError(err instanceof Error ? err.message : "Something broke.");
      setView("intake");
    }
  }

  async function draft() {
    if (!result) return;
    setDrafting(true);
    setError(null);
    setView("letter");
    try {
      const res = await fetch("/api/draft", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ intake, licenseType: result.license_type }),
      });
      const json = await readJson(res);
      if (!res.ok) {
        throw new Error(
          typeof json?.error === "string"
            ? json.error
            : `Draft failed (HTTP ${res.status}).`,
        );
      }
      if (typeof json?.letter !== "string") {
        throw new Error("The server returned an unreadable response.");
      }
      setLetter(json.letter);
    } catch (err) {
      console.error("[draft] failed:", err);
      setError(err instanceof Error ? err.message : "Could not draft the letter.");
      setView("check");
    } finally {
      setDrafting(false);
    }
  }

  /** Save answers once, then fill them into every draft already written. */
  function saveFacts(patch: Facts) {
    const next = { ...facts, ...patch };
    setFacts(next);
    setTaskState((prev) => {
      const out: TaskStateMap = {};
      for (const [id, st] of Object.entries(prev)) {
        out[id] = st.composed
          ? { ...st, composed: applyFacts(st.composed, next) }
          : st;
      }
      return out;
    });
  }

  function reset() {
    clearSession();
    setRestoredAt(null);
    setView("intake");
    setResult(null);
    setTaskState({});
    setFacts({});
    setLetter("");
    setError(null);
  }

  return (
    <>
      <Header />
      <main
        className={`mx-auto w-full flex-1 px-5 py-12 md:px-8 ${
          view === "check" ? "max-w-[72rem]" : "max-w-[40rem]"
        }`}
      >
        {error ? (
          <div
            role="alert"
            className="mb-10 rounded-[var(--panel-radius)] border border-brick px-5 py-4"
          >
            <p className="pu-label text-brick">Couldn&apos;t check</p>
            <p className="mt-1 text-[0.9375rem]">{error}</p>
            <button
              type="button"
              onClick={() => (view === "intake" ? research() : setError(null))}
              className="pu-action mt-3 inline-block text-cobalt underline underline-offset-4"
            >
              Try again
            </button>
          </div>
        ) : null}

        {view === "intake" ? (
          <IntakeForm value={intake} onChange={setIntake} onSubmit={research} />
        ) : null}

        {view === "printing" ? <PrintingCheck /> : null}

        {view === "check" && result ? (
          (() => {
            const items = packetItems(result, taskState);
            const counts = packetCounts(items);
            const panel = (
              <PacketPanel items={items} taskState={taskState} intake={intake} />
            );
            const sheet = (
              <CheckSheet
                intake={intake}
                result={result}
                taskState={taskState}
                onTaskChange={(taskId, patch) =>
                  setTaskState((prev) => ({
                    ...prev,
                    [taskId]: { ...prev[taskId], ...patch },
                  }))
                }
                onDraft={draft}
                onReset={reset}
                facts={facts}
                onSaveFacts={saveFacts}
              />
            );
            return (
              <>
                {restoredAt ? (
                  <p className="pu-support mb-8">
                    Picked up where you left off — saved in this browser on{" "}
                    {new Date(restoredAt).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                    . Start over clears it.
                  </p>
                ) : null}

                <details className="mb-10 border-y border-rule/50 py-4 lg:hidden">
                  <summary className="pu-action cursor-pointer text-slate">
                    <span className="ml-1">
                      Your packet — {counts.ready} of {counts.total} ready
                    </span>
                  </summary>
                  <div className="mt-5">{panel}</div>
                </details>

                <div className="lg:grid lg:grid-cols-[minmax(0,40rem)_17rem] lg:gap-14">
                  <div className="min-w-0">{sheet}</div>
                  <aside className="hidden lg:block">
                    <div className="sticky top-10 border-l border-rule/50 pl-6">
                      {panel}
                    </div>
                  </aside>
                </div>
              </>
            );
          })()
        ) : null}

        {view === "letter" ? (
          drafting ? (
            <div className="flex flex-col items-center py-10 text-center">
              <ShakerLoader size={170} />
              <h1 className="pu-title mt-8">Letter to your NPU</h1>
              <p className="pu-mono mt-4 text-[0.875rem] text-slate">
                <span role="status">Drafting your letter…</span>
              </p>
            </div>
          ) : (
            <NpuLetter
              intake={intake}
              letter={letter}
              onChange={setLetter}
              onBack={() => setView("check")}
            />
          )
        ) : null}
      </main>
      <Footer />
    </>
  );
}

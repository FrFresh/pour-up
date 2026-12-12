"use client";

import { useState } from "react";
import CheckSheet from "@/components/CheckSheet";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import IntakeForm from "@/components/IntakeForm";
import NpuLetter from "@/components/NpuLetter";
import PrintingCheck from "@/components/PrintingCheck";
import { EMPTY_INTAKE, type Intake, type ResearchResult } from "@/lib/types";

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
  const [done, setDone] = useState<Record<number, boolean>>({});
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
      setDone({});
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

  function reset() {
    setView("intake");
    setResult(null);
    setDone({});
    setLetter("");
    setError(null);
  }

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-[40rem] flex-1 px-5 py-12 md:px-8">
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
          <CheckSheet
            intake={intake}
            result={result}
            done={done}
            onToggle={(i) => setDone((d) => ({ ...d, [i]: !d[i] }))}
            onDraft={draft}
            onReset={reset}
          />
        ) : null}

        {view === "letter" ? (
          drafting ? (
            <div>
              <h1 className="pu-title">Letter to your NPU</h1>
              <p className="pu-mono mt-3 flex items-center gap-2.5 text-[0.875rem] text-slate">
                <span
                  aria-hidden
                  className="pu-pulse inline-block h-2 w-2 shrink-0 bg-cobalt"
                />
                <span role="status">Drafting your letter…</span>
              </p>
              <div className="pu-panel mt-8 px-5 py-6 md:px-8" aria-hidden>
                <div className="space-y-3">
                  {Array.from({ length: 10 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-3.5 bg-ink/6"
                      style={{ width: `${70 + ((i * 17) % 28)}%` }}
                    />
                  ))}
                </div>
              </div>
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

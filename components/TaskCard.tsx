"use client";

import { useState } from "react";
import { applyFacts, openBlanks, type Facts } from "@/lib/facts";
import type { AddressLookup } from "@/lib/atlanta-gis";
import type { Intake, Task, TaskState, TaskStatus } from "@/lib/types";

const KIND_LABEL: Record<Task["kind"], string> = {
  download: "Download",
  draft: "Draft",
  commission: "Commission",
  gather: "Gather",
  confirm: "Confirm",
};

function domainOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function download(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function TaskCard({
  task,
  intake,
  licenseType,
  state,
  onChange,
  stepOfTask,
  facts,
  onSaveFacts,
}: {
  task: Task;
  intake: Intake;
  licenseType: string;
  state: TaskState;
  onChange: (patch: Partial<TaskState>) => void;
  stepOfTask: Record<string, number>;
  facts: Facts;
  onSaveFacts: (patch: Facts) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [answers, setAnswers] = useState<Facts>({});
  const [looking, setLooking] = useState(false);

  async function runLookup() {
    setLooking(true);
    setError(null);
    try {
      const res = await fetch("/api/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: intake.address }),
      });
      const json = (await res.json()) as AddressLookup & { error?: string };
      if (!res.ok) throw new Error(json.error ?? `Lookup failed (${res.status}).`);
      onChange({ lookup: json, done: json.found ? true : state.done });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The lookup failed.");
    } finally {
      setLooking(false);
    }
  }

  // Anything the draft still needs that we have not been told yet.
  const blanks = state.composed ? openBlanks(state.composed, facts) : [];

  const unlockedSteps = [
    ...new Set(task.unlocks.map((id) => stepOfTask[id]).filter(Boolean)),
  ].sort((a, b) => a - b);

  async function compose() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/compose", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ intake, task, licenseType, facts }),
      });
      const text = await res.text();
      let json: Record<string, unknown> | null = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
      if (!res.ok || typeof json?.body !== "string") {
        throw new Error(
          typeof json?.error === "string" ? json.error : `Failed (HTTP ${res.status}).`,
        );
      }
      onChange({
        // Fill in anything already answered, even if the model re-emitted it.
        composed: applyFacts(json.body, facts),
        subject: typeof json.subject === "string" ? json.subject : task.title,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not write it.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!state.composed) return;
    try {
      await navigator.clipboard.writeText(state.composed);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const slug =
    task.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "pour-up";

  return (
    <li className="border-t border-rule/40 py-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="pu-action text-slate">{KIND_LABEL[task.kind]}</span>
        <h4 className="pu-label flex-1">{task.title}</h4>
        {task.kind === "commission" && state.received ? (
          <span className="pu-status pu-status-checked shrink-0">Received</span>
        ) : state.done ? (
          <span className="pu-status pu-status-done shrink-0">
            {task.kind === "commission" ? "Sent" : "Done"}
          </span>
        ) : null}
      </div>

      {task.who ? <p className="pu-support mt-1">{task.who}</p> : null}

      {unlockedSteps.length > 0 ? (
        <p className="pu-support mt-1">
          Needed for step{unlockedSteps.length > 1 ? "s" : ""}{" "}
          {unlockedSteps.join(" and ")}
        </p>
      ) : null}

      {task.verification_note ? (
        <p className="pu-support mt-2">{task.verification_note}</p>
      ) : null}

      <div className="mt-4">
        {task.kind === "download" && task.official_url ? (
          <a
            href={task.official_url}
            target="_blank"
            rel="noopener noreferrer"
            className="pu-button pu-action"
            onClick={() => onChange({ done: true })}
          >
            Download form
          </a>
        ) : null}

        {task.tool === "npu_zoning_lookup" ? (
          <LookupPanel
            address={intake.address}
            lookup={state.lookup}
            busy={looking}
            onRun={runLookup}
          />
        ) : null}

        {task.kind === "gather" && task.tool !== "npu_zoning_lookup" ? (
          <div>
            {task.checklist.length > 0 ? (
              <>
                <p className="pu-support">It has to show:</p>
                <ul className="mt-2 mb-4">
                  {task.checklist.map((item, i) => (
                    <li
                      key={i}
                      className="border-t border-rule/30 py-2 text-[0.9375rem]"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <button
              type="button"
              onClick={() => onChange({ done: !state.done })}
              className={`pu-button pu-action ${state.done ? "pu-button-secondary" : ""}`}
            >
              {state.done ? "Not yet" : "I have this"}
            </button>
          </div>
        ) : null}

        {task.kind === "confirm" ? (
          <ConfirmPanel
            task={task}
            state={state}
            onChange={onChange}
            unlockedSteps={unlockedSteps}
          />
        ) : null}

        {(task.kind === "commission" || task.kind === "draft") && !state.composed ? (
          <button
            type="button"
            onClick={compose}
            disabled={busy}
            className="pu-button pu-action"
          >
            {busy
              ? "Writing…"
              : task.kind === "commission"
                ? "Write my request"
                : "Draft it"}
          </button>
        ) : null}

        {(task.kind === "commission" || task.kind === "draft") && state.composed ? (
          <div>
            <p className="pu-status pu-status-review mb-3 inline-flex">
              Draft, review before sending
            </p>
            {state.subject ? (
              <p className="pu-mono mb-2 text-[0.875rem]">
                <span className="pu-action text-slate">Subject</span>{" "}
                {state.subject}
              </p>
            ) : null}
            <textarea
              value={state.composed}
              onChange={(e) => onChange({ composed: e.target.value })}
              spellCheck
              style={{ minHeight: "22rem" }}
              className="pu-field w-full resize-y leading-7"
            />
            {blanks.length > 0 ? (
              <div className="mt-4 border-l-2 border-cobalt pl-4">
                <p className="pu-action text-slate">
                  Fill in the blanks — asked once, reused everywhere
                </p>
                <div className="mt-3 space-y-3">
                  {blanks.map((b) => (
                    <label key={b.key} className="block">
                      <span className="pu-support">
                        {b.key.toLowerCase()}
                        {b.hint ? ` — ${b.hint}` : ""}
                      </span>
                      <input
                        className="pu-field mt-1"
                        value={answers[b.key] ?? ""}
                        onChange={(e) =>
                          setAnswers((a) => ({ ...a, [b.key]: e.target.value }))
                        }
                      />
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const filled = Object.fromEntries(
                      Object.entries(answers).filter(([, v]) => v.trim()),
                    );
                    if (Object.keys(filled).length === 0) return;
                    onSaveFacts(filled);
                    setAnswers({});
                  }}
                  className="pu-button pu-action mt-3"
                >
                  Save and fill in
                </button>
              </div>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={copy}
                className="pu-button pu-button-secondary pu-action"
              >
                {copied ? "Copied" : "Copy"}
              </button>
              {task.kind === "commission" ? (
                <a
                  className="pu-button pu-button-secondary pu-action"
                  href={`mailto:?subject=${encodeURIComponent(
                    state.subject ?? task.title,
                  )}&body=${encodeURIComponent(state.composed)}`}
                >
                  Open in email
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => download(`${slug}.txt`, state.composed ?? "")}
                  className="pu-button pu-button-secondary pu-action"
                >
                  Download .txt
                </button>
              )}
              <button
                type="button"
                onClick={() => onChange({ done: !state.done })}
                className="pu-button pu-button-secondary pu-action"
              >
                {state.done ? "Not sent yet" : "I sent this"}
              </button>
              {task.kind === "commission" && state.done ? (
                <button
                  type="button"
                  onClick={() => onChange({ received: !state.received })}
                  className={`pu-button pu-action ${state.received ? "pu-button-secondary" : ""}`}
                >
                  {state.received ? "Not received yet" : "I have the document"}
                </button>
              ) : null}
            </div>
            <p className="pu-support mt-3">
              {task.kind === "commission"
                ? "Nothing is sent for you. Send it yourself, then mark the document received when it arrives."
                : "Nothing is sent for you. Review it, then send it yourself."}
            </p>
          </div>
        ) : null}

        {error ? (
          <p className="mt-3 text-[0.9375rem] text-brick" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <details className="mt-4">
        <summary className="pu-action cursor-pointer text-slate">
          <span className="ml-1">Evidence</span>
        </summary>
        <blockquote className="mt-3 border-l-2 border-rule pl-4 text-[0.9375rem] text-slate">
          &ldquo;{task.requirement_quote}&rdquo;
        </blockquote>
        <a
          href={task.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="pu-action mt-2 inline-block text-cobalt underline underline-offset-4"
        >
          {domainOf(task.source_url)} ↗
        </a>
      </details>
    </li>
  );
}

function LookupPanel({
  address,
  lookup,
  busy,
  onRun,
}: {
  address: string;
  lookup: AddressLookup | undefined;
  busy: boolean;
  onRun: () => void;
}) {
  if (!lookup) {
    return (
      <div>
        <p className="pu-support mb-3">
          Pour Up can read this straight from the city&apos;s planning map for{" "}
          {address}.
        </p>
        <button
          type="button"
          onClick={onRun}
          disabled={busy}
          className="pu-button pu-action"
        >
          {busy ? "Asking the city map…" : "Look it up for me"}
        </button>
      </div>
    );
  }

  if (!lookup.found) {
    return (
      <div>
        <div className="rounded-[var(--panel-radius)] bg-peach px-4 py-3">
          <p className="pu-label text-ink">Needs review</p>
          <p className="mt-1 text-[0.9375rem] text-ink">{lookup.note}</p>
        </div>
        <button
          type="button"
          onClick={onRun}
          disabled={busy}
          className="pu-button pu-button-secondary pu-action mt-3"
        >
          {busy ? "Asking the city map…" : "Try again"}
        </button>
      </div>
    );
  }

  const rows: [string, string | null][] = [
    ["Address on file", lookup.matchedAddress],
    ["NPU", lookup.npu],
    ["Neighborhood", lookup.neighborhood],
    ["Zoning", lookup.zoningClass],
    ["Overlay", lookup.overlay],
  ];

  return (
    <div>
      <p className="pu-status pu-status-checked mb-3 inline-flex">
        <span>Answered from the city map</span>
      </p>
      <dl>
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div
              key={label}
              className="flex flex-wrap items-baseline gap-x-3 border-t border-rule/40 py-2"
            >
              <dt className="pu-action text-slate">{label}</dt>
              <dd className="pu-mono ml-auto text-[0.9375rem]">{value}</dd>
            </div>
          ))}
      </dl>

      <p className="pu-support mt-3">
        This is what the city has on record. It does not say whether your use is
        permitted — that is the question for Zoning in this step.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <a
          href={lookup.source}
          target="_blank"
          rel="noopener noreferrer"
          className="pu-action text-cobalt underline underline-offset-4"
        >
          gis.atlantaga.gov ↗
        </a>
        {lookup.zoningOrdinanceUrl ? (
          <a
            href={lookup.zoningOrdinanceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="pu-action text-cobalt underline underline-offset-4"
          >
            Read the {lookup.zoningClass} ordinance ↗
          </a>
        ) : null}
        <button
          type="button"
          onClick={onRun}
          disabled={busy}
          className="pu-action text-slate underline underline-offset-4"
        >
          {busy ? "Checking…" : "Check again"}
        </button>
      </div>
    </div>
  );
}

function ConfirmPanel({
  task,
  state,
  onChange,
  unlockedSteps,
}: {
  task: Task;
  state: TaskState;
  onChange: (patch: Partial<TaskState>) => void;
  unlockedSteps: number[];
}) {
  const choices: { value: TaskStatus; label: string }[] = [
    { value: "confirmed", label: "Confirmed" },
    { value: "not_approved", label: "Not approved" },
    { value: "waiting", label: "Still waiting" },
  ];

  return (
    <div>
      {task.question ? (
        <div className="border-l-2 border-cobalt pl-4">
          <p className="pu-action text-slate">Ask them exactly this</p>
          <p className="mt-1 text-[1rem]">{task.question}</p>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {choices.map((c) => {
          const active = state.status === c.value;
          return (
            <button
              key={c.value}
              type="button"
              aria-pressed={active}
              onClick={() =>
                onChange({
                  status: active ? undefined : c.value,
                  done: active ? false : c.value !== "waiting",
                })
              }
              className={`min-h-11 rounded-[var(--control-radius)] border px-4 text-[0.9375rem] transition-colors ${
                active
                  ? "border-cobalt bg-cobalt font-bold text-paper"
                  : "border-rule bg-paper text-ink hover:border-ink"
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {state.status === "not_approved" ? (
        <div className="mt-4 rounded-[var(--panel-radius)] bg-peach px-4 py-3">
          <p className="pu-label text-ink">Needs review</p>
          <p className="mt-1 text-[0.9375rem] text-ink">
            {unlockedSteps.length > 0
              ? `Step${unlockedSteps.length > 1 ? "s" : ""} ${unlockedSteps.join(" and ")} depend on this answer, so stop and sort this out before you spend money on them.`
              : "Later steps depend on this answer. Sort this out with the city before you go further."}{" "}
            Pour Up records what they told you; it cannot change their decision.
          </p>
        </div>
      ) : null}

      <label className="mt-4 block">
        <span className="pu-action text-slate">What they said</span>
        <textarea
          value={state.notes ?? ""}
          onChange={(e) => onChange({ notes: e.target.value })}
          rows={3}
          placeholder="Who you spoke to, when, and what they told you"
          className="pu-field mt-2 w-full resize-y"
        />
      </label>
    </div>
  );
}

"use client";

import type { Facts } from "@/lib/facts";
import { packetCounts, packetItems } from "@/lib/packet";
import TaskCard from "./TaskCard";
import {
  BUSINESS_TYPES,
  labelFor,
  type Intake,
  type OfficeContact,
  type ResearchResult,
  type ResearchStep,
  type TaskStateMap,
} from "@/lib/types";

function firstAmount(fee: string | null): number | null {
  if (!fee) return null;
  const m = fee.match(/\$\s?([\d,]+(?:\.\d{1,2})?)/);
  if (!m) return null;
  const n = Number.parseFloat(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

function money(n: number) {
  return `$${n.toLocaleString("en-US", {
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function domainOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function stamped(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-3.5 w-3.5" fill="none">
      <path
        d="M3.5 8.5 6.5 11.5 12.5 4.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
      />
    </svg>
  );
}

function ReviewIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-3.5 w-3.5" fill="none">
      <path
        d="M8 2.5 15 14H1L8 2.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M8 6.5v3.2" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="8" cy="11.8" r="0.9" fill="currentColor" />
    </svg>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="pu-action shrink-0 text-slate">{label}</span>
      <span className="pu-leader" />
      <span className="pu-mono max-w-[62%] text-right text-[0.875rem] break-words">
        {value}
      </span>
    </div>
  );
}

export default function CheckSheet({
  intake,
  result,
  taskState,
  onTaskChange,
  onDraft,
  onReset,
  facts,
  onSaveFacts,
}: {
  intake: Intake;
  result: ResearchResult;
  taskState: TaskStateMap;
  onTaskChange: (taskId: string, patch: Record<string, unknown>) => void;
  onDraft: () => void;
  onReset: () => void;
  facts: Facts;
  onSaveFacts: (patch: Facts) => void;
}) {
  // Which step each task belongs to, so "Needed for steps 4 and 6" is real.
  const stepOfTask: Record<string, number> = {};
  result.steps.forEach((step, i) =>
    step.tasks.forEach((t) => {
      stepOfTask[t.id] = i + 1;
    }),
  );
  const packet = packetCounts(packetItems(result, taskState));
  const fees = result.steps
    .map((s) => firstAmount(s.fee))
    .filter((n): n is number => n !== null);
  const total = fees.reduce((a, b) => a + b, 0);

  const scheduleAmounts = result.fee_schedule
    .map((r) => firstAmount(r.amount))
    .filter((n): n is number => n !== null);
  const scheduleLow = scheduleAmounts.length ? Math.min(...scheduleAmounts) : null;
  const scheduleHigh = scheduleAmounts.length ? Math.max(...scheduleAmounts) : null;
  const scheduleRange =
    scheduleLow !== null && scheduleHigh !== null
      ? scheduleLow === scheduleHigh
        ? money(scheduleLow)
        : `${money(scheduleLow)}–${money(scheduleHigh)}`
      : null;

  const checked = result.steps.filter((s) => s.verified).length;
  const progress = packet.total
    ? Math.round((packet.ready / packet.total) * 100)
    : 0;

  return (
    <div>
      <div className="mb-8">
        <h1 className="pu-title">{intake.businessName}</h1>
        <p className="pu-mono mt-2 text-[0.875rem] text-slate">
          {intake.address}
        </p>
      </div>

      <section className="border-t border-b border-rule/50 py-6">
        <div className="space-y-2">
          <MetaRow label="License type" value={result.license_type} />
          <MetaRow
            label="Filing"
            value={`${intake.applicationType === "renewal" ? "Renewal" : "New"} · ${labelFor(BUSINESS_TYPES, intake.businessType)}`}
          />
          <MetaRow
            label="Line items"
            value={String(result.steps.length).padStart(2, "0")}
          />
          <MetaRow label="Last checked" value={stamped(result.generated_at)} />
        </div>

        <div className="mt-6">
          <div className="h-1 w-full bg-rule/30">
            <div
              className="h-full bg-cobalt transition-[width] duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="pu-mono mt-2 text-[0.8125rem] text-slate">
            {packet.ready} of {packet.total} items ready ·{" "}
            <span className="text-pine">
              {checked} of {result.steps.length} steps source verified
            </span>
          </p>
        </div>

        {result.license_summary ? (
          <p className="mt-6 text-[0.9375rem] text-slate">
            {result.license_summary}
          </p>
        ) : null}
      </section>

      <ol className="mt-12">
        {result.steps.map((step, i) => (
          <LineItem
            key={`${step.title}-${i}`}
            step={step}
            index={i}
            total={result.steps.length}
            intake={intake}
            licenseType={result.license_type}
            taskState={taskState}
            onTaskChange={onTaskChange}
            stepOfTask={stepOfTask}
            facts={facts}
            onSaveFacts={onSaveFacts}
          />
        ))}
      </ol>

      {result.verify_with_city.length > 0 ? (
        <section className="mt-12 rounded-[var(--panel-radius)] bg-peach px-5 py-6 md:px-8">
          <h2 className="pu-section flex items-center gap-2 text-ink">
            <ReviewIcon />
            Needs review
          </h2>
          <p className="mt-1 text-[0.9375rem] text-ink">
            The sources did not settle these. Confirm them with the city before
            you file.
          </p>
          <ul className="mt-4 space-y-3">
            {result.verify_with_city.map((note, i) => (
              <li
                key={i}
                className="border-t border-ink/20 pt-3 text-[0.9375rem] text-ink"
              >
                {note}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-12 border-t border-ink pt-6">
        <div className="flex items-baseline gap-3">
          <h2 className="pu-action text-slate">Known fees</h2>
          <span className="pu-leader" />
          <span className="pu-mono text-[1.75rem] leading-none font-medium">
            {fees.length > 0 ? money(total) : scheduleRange ? scheduleRange : "—"}
          </span>
        </div>

        {scheduleRange && fees.length > 0 ? (
          <div className="mt-3 flex items-baseline gap-3">
            <span className="pu-mono text-[0.875rem] text-slate">
              + annual license fee
            </span>
            <span className="pu-leader" />
            <span className="pu-mono shrink-0 text-[0.875rem]">
              {scheduleRange}
            </span>
          </div>
        ) : null}

        <p className="pu-support mt-3">
          {fees.length > 0
            ? `${fees.length} of ${result.steps.length} line items state a fee. Totals the first amount on each line.`
            : "Annual license fee by type. No filing fee was stated on an individual line."}{" "}
          Other fees exist that no source stated.
        </p>

        {result.next_deadline ? (
          <p className="pu-mono mt-4 text-[0.875rem]">
            <span className="pu-action text-slate">Next deadline</span>{" "}
            {result.next_deadline}
          </p>
        ) : (
          <p className="pu-support mt-4">No deadline date stated by a source.</p>
        )}
      </section>

      {result.fee_schedule.length > 0 ? (
        <section className="mt-12">
          <h2 className="pu-action text-slate">Annual license fee by type</h2>
          <ul className="mt-4">
            {result.fee_schedule.map((row, i) => (
              <li
                key={`${row.label}-${i}`}
                className="flex items-baseline gap-3 border-t border-rule/50 py-3"
              >
                <span className="text-[0.9375rem]">{row.label}</span>
                <span className="pu-leader" />
                <span className="pu-mono shrink-0 text-[0.875rem]">
                  {row.amount}
                </span>
              </li>
            ))}
          </ul>
          <p className="pu-support mt-3">
            Which row applies depends on what you pour. Confirm your category
            before you pay.
          </p>
        </section>
      ) : null}

      {result.office_contact ? (
        <FilingOffice office={result.office_contact} />
      ) : null}

      <p className="mt-12 border-t border-rule/50 pt-6 text-slate">
        Pour Up checked these requirements against the city and state pages
        above. You still file the application with the City of Atlanta yourself.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="button" onClick={onDraft} className="pu-button pu-action">
          Draft my NPU letter
        </button>
        <button
          type="button"
          onClick={onReset}
          className="pu-button pu-button-secondary pu-action"
        >
          Start over
        </button>
      </div>
    </div>
  );
}

function FilingOffice({ office }: { office: OfficeContact }) {
  return (
    <section className="mt-12 border-t border-rule/50 pt-6">
      <h2 className="pu-action text-slate">Where this gets filed</h2>
      <p className="pu-label mt-3">{office.name}</p>
      {office.address ? (
        <p className="pu-mono mt-1 text-[0.875rem] text-slate">
          {office.address}
        </p>
      ) : null}
      {office.phone || office.email ? (
        <p className="pu-mono mt-1 text-[0.875rem] text-slate">
          {[office.phone, office.email].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      {office.hours ? (
        <p className="pu-mono mt-1 text-[0.875rem] text-slate">{office.hours}</p>
      ) : null}
      <a
        href={office.source_url}
        target="_blank"
        rel="noopener noreferrer"
        className="pu-action mt-3 inline-block text-cobalt underline underline-offset-4"
      >
        {domainOf(office.source_url)} ↗
      </a>
    </section>
  );
}

function LineItem({
  step,
  index,
  total,
  intake,
  licenseType,
  taskState,
  onTaskChange,
  stepOfTask,
  facts,
  onSaveFacts,
}: {
  step: ResearchStep;
  index: number;
  total: number;
  intake: Intake;
  licenseType: string;
  taskState: TaskStateMap;
  onTaskChange: (taskId: string, patch: Record<string, unknown>) => void;
  stepOfTask: Record<string, number>;
  facts: Facts;
  onSaveFacts: (patch: Facts) => void;
}) {
  const doneCount = step.tasks.filter((t) => taskState[t.id]?.done).length;
  const allDone = step.tasks.length > 0 && doneCount === step.tasks.length;

  return (
    <li className="border-t border-rule/50 py-8 last:border-b last:border-rule/50">
      <div className={allDone ? "opacity-55 transition-opacity" : "transition-opacity"}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className="pu-action text-slate">
            Step {String(index + 1).padStart(2, "0")} of{" "}
            {String(total).padStart(2, "0")}
          </span>
          {step.tasks.length > 0 ? (
            <span className="pu-mono text-[0.8125rem] text-slate">
              {doneCount} of {step.tasks.length} done
            </span>
          ) : null}
        </div>

        <div className="mt-3 flex items-baseline gap-3">
          <h3 className="pu-section">{step.title}</h3>
          {step.fee ? <span className="pu-leader hidden sm:block" /> : null}
          {step.fee ? (
            <span className="pu-mono ml-auto shrink-0 text-[1rem] font-medium sm:ml-0">
              {step.fee.match(/\$\s?[\d,]+(?:\.\d{1,2})?/)?.[0] ?? step.fee}
            </span>
          ) : null}
        </div>

        {step.fee && step.fee.length > 14 ? (
          <p className="pu-support mt-1">{step.fee}</p>
        ) : null}

        {step.outcome ? <p className="mt-3 text-slate">{step.outcome}</p> : null}

        {step.why_it_matters ? (
          <p className="pu-support mt-2">{step.why_it_matters}</p>
        ) : null}

        {step.tasks.length > 0 ? (
          <ul className="mt-6">
            {step.tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                intake={intake}
                licenseType={licenseType}
                state={taskState[task.id] ?? {}}
                onChange={(patch) => onTaskChange(task.id, patch)}
                stepOfTask={stepOfTask}
                facts={facts}
                onSaveFacts={onSaveFacts}
              />
            ))}
          </ul>
        ) : null}

        <p className="pu-support mt-6">{step.agency}</p>

        {step.timing ? (
          <p className="pu-support mt-1">
            {step.timing.text} —{" "}
            <a
              href={step.timing.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-cobalt underline underline-offset-4"
            >
              as stated by {domainOf(step.timing.source_url)} ↗
            </a>
          </p>
        ) : null}

        {!step.verified ? (
          <div className="mt-4 bg-peach px-4 py-3">
            <p className="pu-label text-ink">Needs review</p>
            <p className="mt-1 text-[0.9375rem] text-ink">
              {step.verification_note ??
                "We could not match this to the source page text."}{" "}
              Confirm it with the City of Atlanta License and Permit Unit.
            </p>
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          {step.verified ? (
            <span className="pu-status pu-status-checked">
              <CheckIcon />
              Source verified
            </span>
          ) : (
            <span className="pu-status pu-status-review">
              <ReviewIcon />
              Needs review
            </span>
          )}
          {step.source_date ? (
            <span className="pu-mono text-[0.8125rem] text-slate">
              {step.source_date}
            </span>
          ) : null}
          <a
            href={step.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="pu-action text-cobalt underline underline-offset-4"
          >
            {domainOf(step.source_url)} ↗
          </a>
        </div>
      </div>
    </li>
  );
}

"use client";

import { packetCounts, type PacketItem, type PacketStatus } from "@/lib/packet";
import type { Intake, TaskStateMap } from "@/lib/types";

const GROUPS: { status: PacketStatus; label: string }[] = [
  { status: "ready", label: "Ready" },
  { status: "in_progress", label: "In progress" },
  { status: "not_started", label: "Not started" },
];

function downloadText(filename: string, text: string) {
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

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "item"
  );
}

export default function PacketPanel({
  items,
  taskState,
  intake,
}: {
  items: PacketItem[];
  taskState: TaskStateMap;
  intake: Intake;
}) {
  const counts = packetCounts(items);
  const drafts = items.filter((i) => taskState[i.task.id]?.composed);

  function downloadAll() {
    const parts = drafts.map((i) => {
      const s = taskState[i.task.id];
      return [
        `=== ${i.task.title} ===`,
        `Step ${i.stepNumber}: ${i.stepTitle}`,
        s?.subject ? `Subject: ${s.subject}` : "",
        "",
        s?.composed ?? "",
        "",
        `Requirement: "${i.task.requirement_quote}"`,
        `Source: ${i.task.source_url}`,
      ]
        .filter(Boolean)
        .join("\n");
    });
    downloadText(
      `${slugify(intake.businessName)}-drafts.txt`,
      [
        `Pour Up drafts — ${intake.businessName}`,
        intake.address,
        "Preparation aid, not legal advice. You still file with the city.",
        "",
        parts.join("\n\n---\n\n"),
      ].join("\n"),
    );
  }

  return (
    <div>
      <h2 className="pu-label">Your packet</h2>
      <p className="pu-mono mt-1 text-[0.8125rem] text-slate">
        {counts.ready} of {counts.total} ready
      </p>

      <div className="mt-3 flex h-1 w-full overflow-hidden bg-rule/30">
        <div
          className="h-full bg-pine"
          style={{ width: `${counts.total ? (counts.ready / counts.total) * 100 : 0}%` }}
        />
        <div
          className="h-full bg-cobalt"
          style={{
            width: `${counts.total ? (counts.inProgress / counts.total) * 100 : 0}%`,
          }}
        />
      </div>

      {GROUPS.map(({ status, label }) => {
        const group = items.filter((i) => i.status === status);
        if (group.length === 0) return null;
        return (
          <section key={status} className="mt-6">
            <h3 className="pu-action text-slate">
              {label} · {group.length}
            </h3>
            <ul className="mt-2">
              {group.map((item) => {
                const state = taskState[item.task.id];
                return (
                  <li
                    key={item.task.id}
                    className="border-t border-rule/40 py-2.5"
                  >
                    <p className="text-[0.875rem] leading-5">{item.task.title}</p>
                    <p className="pu-mono mt-0.5 text-[0.7rem] text-slate">
                      Step {String(item.stepNumber).padStart(2, "0")}
                    </p>
                    {state?.composed ? (
                      <button
                        type="button"
                        onClick={() =>
                          downloadText(
                            `${slugify(item.task.title)}.txt`,
                            state.composed ?? "",
                          )
                        }
                        className="pu-action mt-1 text-cobalt underline underline-offset-4"
                      >
                        Download draft
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {drafts.length > 0 ? (
        <button
          type="button"
          onClick={downloadAll}
          className="pu-button pu-button-secondary pu-action mt-6 w-full"
        >
          Download all drafts
        </button>
      ) : null}

      <p className="pu-support mt-4">
        Counts only what you have marked. Nothing here is filed for you.
      </p>
    </div>
  );
}

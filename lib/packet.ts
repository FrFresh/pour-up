import type { ResearchResult, Task, TaskState, TaskStateMap } from "./types";

export type PacketStatus = "ready" | "in_progress" | "not_started";

export type PacketItem = {
  task: Task;
  stepNumber: number;
  stepTitle: string;
  status: PacketStatus;
};

/**
 * Only tasks that produce a tangible artifact belong in the packet.
 * "confirm" tasks are questions for an agency, not documents, so they are
 * tracked on the step instead — counting them here would inflate the total.
 */
const PACKET_KINDS = new Set<Task["kind"]>([
  "download",
  "draft",
  "commission",
  "gather",
]);

/**
 * Ready means the applicant actually holds the document. For a commission,
 * sending the request is only progress — the surveyor or accountant still has
 * to deliver, so it stays "in progress" until they mark it received.
 */
export function statusOf(task: Task, state: TaskState | undefined): PacketStatus {
  const s = state ?? {};
  switch (task.kind) {
    case "commission":
      if (s.received) return "ready";
      return s.composed || s.done ? "in_progress" : "not_started";
    case "draft":
      if (s.done) return "ready";
      return s.composed ? "in_progress" : "not_started";
    case "download":
    case "gather":
      return s.done ? "ready" : "not_started";
    default:
      return "not_started";
  }
}

export function packetItems(
  result: ResearchResult,
  taskState: TaskStateMap,
): PacketItem[] {
  const items: PacketItem[] = [];
  result.steps.forEach((step, i) => {
    for (const task of step.tasks) {
      if (!PACKET_KINDS.has(task.kind)) continue;
      items.push({
        task,
        stepNumber: i + 1,
        stepTitle: step.title,
        status: statusOf(task, taskState[task.id]),
      });
    }
  });
  return items;
}

export function packetCounts(items: PacketItem[]) {
  return {
    total: items.length,
    ready: items.filter((i) => i.status === "ready").length,
    inProgress: items.filter((i) => i.status === "in_progress").length,
    notStarted: items.filter((i) => i.status === "not_started").length,
  };
}

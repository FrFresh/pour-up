export const BUSINESS_TYPES = [
  { value: "restaurant", label: "Restaurant" },
  { value: "bar", label: "Bar / lounge" },
  { value: "package_store", label: "Package store (retail)" },
  { value: "event_venue", label: "Event venue" },
] as const;

export const ENTITY_TYPES = [
  { value: "llc", label: "LLC" },
  { value: "corporation", label: "Corporation" },
  { value: "sole_proprietor", label: "Sole proprietor" },
  { value: "partnership", label: "Partnership" },
  { value: "non_profit", label: "Non-profit" },
] as const;

export type BusinessType = (typeof BUSINESS_TYPES)[number]["value"];
export type EntityType = (typeof ENTITY_TYPES)[number]["value"];
export type ApplicationType = "new" | "renewal";

export type Intake = {
  businessName: string;
  address: string;
  businessType: BusinessType;
  entityType: EntityType;
  applicationType: ApplicationType;
  liveEntertainment: boolean;
};

export const EMPTY_INTAKE: Intake = {
  businessName: "",
  address: "",
  businessType: "restaurant",
  entityType: "llc",
  applicationType: "new",
  liveEntertainment: false,
};

export const DEMO_INTAKE: Intake = {
  businessName: "Westside Hot Chicken & Bar",
  // A real, verifiable Atlanta address: the NPU and zoning lookup needs one
  // the city actually has on file. The business itself is fictional.
  address: "1100 Howell Mill Road NW, Atlanta, GA 30318",
  businessType: "restaurant",
  entityType: "llc",
  applicationType: "new",
  liveEntertainment: true,
};

export function labelFor(
  list: readonly { value: string; label: string }[],
  value: string,
) {
  return list.find((o) => o.value === value)?.label ?? value;
}

/** One row of the annual license fee table, each verified on its own quote. */
export type FeeScheduleRow = {
  label: string;
  amount: string;
  evidence_quote: string;
  source_url: string;
};

/** Where the application actually gets filed. */
export type OfficeContact = {
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  hours: string | null;
  source_url: string;
};

/** A task Pour Up can carry out in-platform rather than hand back. */
export type TaskTool = "npu_zoning_lookup";

export const TASK_KINDS = [
  "download",
  "draft",
  "commission",
  "gather",
  "confirm",
] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

/** A timing claim, only ever shown when a source states it. */
export type SourcedTiming = {
  text: string;
  quote: string;
  source_url: string;
};

/** One thing the applicant can actually do right now. */
export type Task = {
  id: string;
  title: string;
  kind: TaskKind;
  /** Who does it or who to contact. null unless a source says. */
  who: string | null;
  /** The exact passage that requires this task. */
  requirement_quote: string;
  source_url: string;
  /** Direct official file. Only ever set for kind "download". */
  official_url: string | null;
  /** For "gather": what the document must show, per the source. */
  checklist: string[];
  /** For "confirm": the exact question to put to the agency. */
  question: string | null;
  depends_on: string[];
  unlocks: string[];
  /** True when requirement_quote was found in the fetched source text. */
  verified: boolean;
  verification_note: string | null;
  /** Set when code changed the model's kind, with the reason. */
  reclassified_from: TaskKind | null;
  /** Something Pour Up can do here instead of sending them elsewhere. */
  tool: TaskTool | null;
};

/** One actionable step in the licensing checklist. */
export type ResearchStep = {
  title: string;
  /** What the applicant will have once this step is done. */
  outcome: string;
  /** One sourced sentence on why it matters, or null. */
  why_it_matters: string | null;
  tasks: Task[];
  fee: string | null;
  agency: string;
  /** Only ever non-null when a source states the timing. */
  timing: SourcedTiming | null;
  source_url: string;
  source_date: string | null;
  evidence_quote: string;
  verified: boolean;
  verification_note: string | null;
};

import type { AddressLookup } from "./atlanta-gis";

export type TaskStatus = "confirmed" | "not_approved" | "waiting";

/** Per-task progress held in the client. */
export type TaskState = {
  done?: boolean;
  /** For "confirm" tasks: what the agency actually said. */
  status?: TaskStatus;
  notes?: string;
  /** Generated request or draft, after any edits. */
  composed?: string;
  subject?: string;
  /**
   * Commission only: the professional has delivered the document. Sending the
   * request is not the same as having it, so these are tracked separately.
   */
  received?: boolean;
  /** Result of an in-platform lookup, when the task has a tool. */
  lookup?: AddressLookup;
};

export type TaskStateMap = Record<string, TaskState>;

export type ResearchResult = {
  license_summary: string;
  license_type: string;
  steps: ResearchStep[];
  next_deadline: string | null;
  fee_schedule: FeeScheduleRow[];
  office_contact: OfficeContact | null;
  verify_with_city: string[];
  /** ISO timestamp of the run that produced this. */
  generated_at: string;
  cached?: boolean;
};

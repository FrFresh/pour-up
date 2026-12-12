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
  address: "1123 Howell Mill Rd NW, Atlanta, GA 30318",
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

/** A form or document a step requires. */
export type DocumentRef = {
  name: string;
  /** Official URL for the form, copied from a retrieved page. null when none was found. */
  url: string | null;
  /** Verbatim passage from a source page that names this document. */
  context: string | null;
};

/** One actionable step in the licensing checklist. */
export type ResearchStep = {
  title: string;
  explanation: string;
  documents: DocumentRef[];
  fee: string | null;
  agency: string;
  effort: string;
  source_url: string;
  /** Year or date the source document states, when it states one. */
  source_date: string | null;
  /** Short verbatim passage from source_url supporting this step. */
  evidence_quote: string;
  /** True when evidence_quote was found in the fetched text for source_url. */
  verified: boolean;
  /** Why verification failed, or why a fee/date was stripped. */
  verification_note: string | null;
};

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

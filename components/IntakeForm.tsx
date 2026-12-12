"use client";

import {
  BUSINESS_TYPES,
  DEMO_INTAKE,
  ENTITY_TYPES,
  type Intake,
} from "@/lib/types";

type Props = {
  value: Intake;
  onChange: (next: Intake) => void;
  onSubmit: () => void;
  busy?: boolean;
};

export default function IntakeForm({ value, onChange, onSubmit, busy }: Props) {
  const set = <K extends keyof Intake>(key: K, v: Intake[K]) =>
    onChange({ ...value, [key]: v });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div className="mb-12">
        <h1 className="pu-editorial">Check your application before you file.</h1>
        <p className="mt-5 max-w-[34rem] text-slate">
          Pour Up reads the City of Atlanta and Georgia Department of Revenue
          sources, then itemizes every step, document and fee — with a source
          and a verbatim quote behind each line.
        </p>
      </div>

      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="pu-section">Your business</h2>
        <button
          type="button"
          onClick={() => onChange(DEMO_INTAKE)}
          className="pu-button pu-button-secondary pu-action"
        >
          Load demo business
        </button>
      </div>

      <div className="space-y-6">
        <Field
          label="Business name"
          htmlFor="businessName"
          example={"For example, Westside Hot Chicken & Bar"}
        >
          <input
            id="businessName"
            className="pu-field"
            required
            autoComplete="off"
            value={value.businessName}
            onChange={(e) => set("businessName", e.target.value)}
          />
        </Field>

        <Field
          label="Street address in Atlanta"
          htmlFor="address"
          example="For example, 1123 Howell Mill Rd NW, Atlanta, GA 30318. Zoning and your NPU depend on it."
        >
          <input
            id="address"
            className="pu-field"
            required
            autoComplete="off"
            value={value.address}
            onChange={(e) => set("address", e.target.value)}
          />
        </Field>

        <fieldset>
          <legend className="pu-label mb-2">Business type</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {BUSINESS_TYPES.map((o) => (
              <Segment
                key={o.value}
                active={value.businessType === o.value}
                onClick={() => set("businessType", o.value)}
              >
                {o.label}
              </Segment>
            ))}
          </div>
        </fieldset>

        <Field label="Entity type" htmlFor="entityType">
          <select
            id="entityType"
            className="pu-field"
            value={value.entityType}
            onChange={(e) =>
              set("entityType", e.target.value as Intake["entityType"])
            }
          >
            {ENTITY_TYPES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>

        <fieldset>
          <legend className="pu-label mb-2">Filing</legend>
          <div className="grid grid-cols-2 gap-2">
            <Segment
              active={value.applicationType === "new"}
              onClick={() => set("applicationType", "new")}
            >
              New license
            </Segment>
            <Segment
              active={value.applicationType === "renewal"}
              onClick={() => set("applicationType", "renewal")}
            >
              Renewal
            </Segment>
          </div>
        </fieldset>

        <div className="border-t border-rule/50 pt-6">
          <label className="flex min-h-11 cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 accent-cobalt"
              checked={value.liveEntertainment}
              onChange={(e) => set("liveEntertainment", e.target.checked)}
            />
            <span>
              <span className="pu-label block">
                We&apos;ll have live entertainment
              </span>
              <span className="pu-support block">
                Live music, DJs or dancing. Different distance rules apply.
              </span>
            </span>
          </label>
        </div>
      </div>

      <div className="mt-12">
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="pu-button pu-action w-full sm:w-auto"
        >
          {busy ? "Reading atlantapd.org…" : "Check my application"}
        </button>
      </div>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  example,
  children,
}: {
  label: string;
  htmlFor: string;
  example?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="pu-label block">
        {label}
      </label>
      {example ? (
        <p className="pu-support mt-1 mb-2">{example}</p>
      ) : (
        <div className="mb-2" />
      )}
      {children}
    </div>
  );
}

function Segment({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-12 rounded-[var(--control-radius)] border px-4 py-3 text-left transition-colors ${
        active
          ? "border-cobalt bg-cobalt font-bold text-paper"
          : "border-rule bg-paper text-ink hover:border-ink"
      }`}
    >
      {children}
    </button>
  );
}

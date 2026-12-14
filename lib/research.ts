import Anthropic from "@anthropic-ai/sdk";
import { tavily } from "@tavily/core";
import { isOfficialUrl, OFFICIAL_DOMAINS, PINNED_SOURCES } from "./sources";
import {
  BUSINESS_TYPES,
  ENTITY_TYPES,
  labelFor,
  type FeeScheduleRow,
  type Intake,
  type OfficeContact,
  type ResearchResult,
  type ResearchStep,
  type SourcedTiming,
  type Task,
  type TaskKind,
  type TaskTool,
  TASK_KINDS,
} from "./types";

const CITY_DOMAINS = ["atlantapd.org", "atlantaga.gov"];
const STATE_DOMAINS = ["dor.georgia.gov"];

export type SourceDoc = {
  title: string;
  url: string;
  content: string;
  score: number;
  pinned: boolean;
};

type TavilyClient = ReturnType<typeof tavily>;

/** Reported to the client so the loader reflects real work, not a timer. */
export type ProgressEvent = { label: string; progress: number };
export type OnProgress = (event: ProgressEvent) => void;

/* ------------------------------------------------------------------ */
/* Retrieval                                                           */
/* ------------------------------------------------------------------ */

function buildQueries(intake: Intake) {
  const type = labelFor(BUSINESS_TYPES, intake.businessType);
  const renewal = intake.applicationType === "renewal";

  const queries = [
    {
      query: renewal
        ? `City of Atlanta alcohol license renewal requirements process ${type}`
        : `City of Atlanta new alcohol license application requirements process ${type}`,
      domains: CITY_DOMAINS,
    },
    {
      query: renewal
        ? `City of Atlanta alcohol license renewal deadline fees late penalty excise tax`
        : `City of Atlanta alcohol license application fee forms packet background check`,
      domains: CITY_DOMAINS,
    },
    {
      query: `Atlanta alcohol license Neighborhood Planning Unit NPU notice zoning compliance public hearing`,
      domains: CITY_DOMAINS,
    },
    {
      query: `Georgia Department of Revenue state alcohol license retail dealer application requirements ${type}`,
      domains: STATE_DOMAINS,
    },
  ];

  if (intake.liveEntertainment) {
    queries.push({
      query: `City of Atlanta live entertainment permit requirements application fee alcohol`,
      domains: CITY_DOMAINS,
    });
  }
  return queries;
}

/**
 * Signals that a passage is worth sending. Fee tables, contact blocks and
 * form links routinely sit deep in a page, so trimming by character count
 * throws them away — scoring keeps them wherever they are.
 */
const VALUE_PATTERNS: [RegExp, number][] = [
  [/\$\s?[\d,]+/, 6], // fees
  [/\]\(https?:\/\//, 5], // links to forms
  [/\b\(?\d{3}\)?[\s.-]?\d{3}[.-]\d{4}\b/, 5], // phone numbers
  [/\b(fee|fees|cost|charge|payable)\b/i, 4],
  [/\b(must|shall|required?|requires)\b/i, 3],
  [/\b(form|application|affidavit|statement|survey|certificate)\b/i, 3],
  [/\b(licen[cs]e|permit)\b/i, 2],
  [/\b(NPU|neighborhood planning)\b/i, 3],
  [/\b(\d+\s*(day|days|week|weeks|month|months|hour|hours))\b/i, 4],
  [/\b(deadline|expires?|renewal|advance notice|prior to)\b/i, 3],
  [/\b(hours of operation|walk-in|monday|address)\b/i, 2],
];

function scoreBlock(block: string) {
  let score = 0;
  for (const [re, weight] of VALUE_PATTERNS) if (re.test(block)) score += weight;
  // Very short fragments carry little even when they match.
  return block.length < 40 ? score * 0.4 : score;
}

/**
 * Keep the highest-signal passages up to a character budget, in page order.
 * Blocks are kept whole so a verbatim quote never straddles a cut.
 */
function condense(text: string, budget: number) {
  if (text.length <= budget) return text;

  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const ranked = blocks
    .map((block, index) => ({ block, index, score: scoreBlock(block) }))
    // Always keep the opening block: it names the page.
    .map((b) => (b.index === 0 ? { ...b, score: b.score + 100 } : b))
    .sort((a, b) => b.score - a.score);

  const kept: { block: string; index: number }[] = [];
  let used = 0;
  for (const candidate of ranked) {
    if (candidate.score <= 0) continue;
    if (used + candidate.block.length > budget) continue;
    kept.push(candidate);
    used += candidate.block.length + 2;
  }

  return kept
    .sort((a, b) => a.index - b.index)
    .map((k) => k.block)
    .join("\n\n");
}

function cleanExtracted(raw: string, budget = 6000) {
  const text = raw
    .split("\n")
    .filter((l) => !/javascript:|^\s*\[!\[|^\s*\[Skip/i.test(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return condense(text, budget);
}

/** Full text of the canonical pages. Runs every time, alongside search. */
async function fetchPinned(client: TavilyClient): Promise<SourceDoc[]> {
  if (PINNED_SOURCES.length === 0) return [];
  try {
    const res = await client.extract(PINNED_SOURCES, {
      extractDepth: "basic",
      format: "markdown",
    });
    const docs = (res.results ?? [])
      .filter((r) => r.rawContent && isOfficialUrl(r.url))
      .map((r) => ({
        title: r.title ?? r.url,
        url: r.url,
        content: cleanExtracted(r.rawContent),
        score: 1,
        pinned: true,
      }));
    for (const f of res.failedResults ?? []) {
      console.error("[research] pinned source failed:", f.url, f.error);
    }
    console.log(`[research] pinned sources fetched: ${docs.length}/${PINNED_SOURCES.length}`);
    return docs;
  } catch (err) {
    console.error("[research] pinned extract failed:", err);
    return [];
  }
}

/** Pull full text for the highest-value non-pinned search hits. */
async function enrichTopPages(client: TavilyClient, docs: SourceDoc[]) {
  const priority = (d: SourceDoc) =>
    (/alcohol/i.test(d.url) ? 2 : 0) + (/licen|permit|fee/i.test(d.url) ? 1 : 0) + d.score;
  const targets = docs
    .filter((d) => !d.pinned)
    .sort((a, b) => priority(b) - priority(a))
    .slice(0, 3);
  if (targets.length === 0) return;

  try {
    const res = await client.extract(
      targets.map((d) => d.url),
      { extractDepth: "basic", format: "markdown" },
    );
    for (const r of res.results ?? []) {
      const doc = docs.find((d) => d.url === r.url);
      if (!doc || !r.rawContent) continue;
      const cleaned = cleanExtracted(r.rawContent, 4500);
      if (cleaned.length > doc.content.length) doc.content = cleaned;
    }
    console.log(`[research] enriched ${targets.length} search pages`);
  } catch (err) {
    console.error("[research] enrich extract failed, using snippets:", err);
  }
}

export async function gatherSources(
  intake: Intake,
  onProgress: OnProgress = () => {},
): Promise<SourceDoc[]> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) throw new Error("TAVILY_API_KEY is not set.");
  const client = tavily({ apiKey });

  onProgress({ label: "Reading atlantapd.org…", progress: 4 });
  const [pinned, ...searches] = await Promise.all([
    fetchPinned(client).then((docs) => {
      onProgress({
        label: `Read ${docs.length} canonical city pages`,
        progress: 11,
      });
      return docs;
    }),
    ...buildQueries(intake).map((q) =>
      client
        .search(q.query, {
          searchDepth: "advanced",
          maxResults: 4,
          chunksPerSource: 3,
          includeDomains: q.domains,
        })
        .catch((err) => {
          console.error("[research] search failed:", err);
          return null;
        }),
    ),
  ]);

  const byUrl = new Map<string, SourceDoc>();
  for (const doc of pinned) byUrl.set(doc.url, doc);

  let dropped = 0;
  for (const result of searches) {
    for (const r of result?.results ?? []) {
      if (!r.url || !r.content) continue;
      // Hard filter: official domains only, whatever Tavily returns.
      if (!isOfficialUrl(r.url)) {
        dropped += 1;
        continue;
      }
      const existing = byUrl.get(r.url);
      if (existing?.pinned) continue; // never downgrade full text to a snippet
      const snippet = r.content.replace(/\s+/g, " ").trim().slice(0, 2500);
      if (!existing || existing.content.length < snippet.length) {
        byUrl.set(r.url, {
          title: r.title ?? r.url,
          url: r.url,
          content: snippet,
          score: Math.max(r.score ?? 0, existing?.score ?? 0),
          pinned: false,
        });
      }
    }
  }
  if (dropped > 0) {
    console.log(`[research] dropped ${dropped} off-domain results`);
  }

  // Snippet-only pages add tokens without adding much: keep the best few.
  const all = [...byUrl.values()];
  const snippets = all
    .filter((d) => !d.pinned)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
  const docs = [...all.filter((d) => d.pinned), ...snippets];
  onProgress({
    label: `Found ${docs.length} official pages`,
    progress: 15,
  });
  await enrichTopPages(client, docs);
  console.log(
    `[research] ${docs.length} official sources (${docs.filter((d) => d.pinned).length} pinned)`,
  );
  return docs;
}

/* ------------------------------------------------------------------ */
/* Verification                                                        */
/* ------------------------------------------------------------------ */

/** Normalize for substring matching: markdown, quotes, and whitespace vary. */
function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/[*_#>|`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Dollar amounts as bare digit strings: "$5,000.00" -> "5000.00" */
function amountsIn(s: string): string[] {
  return (s.match(/\$\s?[\d,]+(?:\.\d{1,2})?/g) ?? []).map((m) =>
    m.replace(/[^\d.]/g, "").replace(/\.00$/, ""),
  );
}

const MONTHS =
  "january|february|march|april|may|june|july|august|september|october|november|december";

/** Date-ish tokens: month names, years, and m/d forms. */
function dateTokensIn(s: string): string[] {
  const t = norm(s);
  const tokens: string[] = [];
  for (const m of t.match(new RegExp(MONTHS, "g")) ?? []) tokens.push(m);
  for (const y of t.match(/\b(19|20)\d{2}\b/g) ?? []) tokens.push(y);
  for (const d of t.match(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g) ?? []) tokens.push(d);
  for (const d of t.match(/\b\d{1,2}(?:st|nd|rd|th)\b/g) ?? []) tokens.push(d);
  return [...new Set(tokens)];
}

/** Does this quote actually appear in the text we fetched for that URL? */
function quoteAppears(quote: string, sourceText: string) {
  const q = norm(quote).replace(/^["']|["'.]+$|\.\.\.$/g, "").trim();
  if (q.length < 12) return false;
  const body = norm(sourceText);
  if (body.includes(q)) return true;
  // Tolerate an elided middle: "start ... end"
  const parts = q.split(/\s*(?:\.\.\.|…)\s*/).filter((p) => p.length > 12);
  if (parts.length > 1) return parts.every((p) => body.includes(p));
  return false;
}

/** Every amount in `value` must also appear in the quote. */
function quoteCarriesAmounts(value: string, quote: string) {
  const need = amountsIn(value);
  if (need.length === 0) return false; // a fee with no number is not a fee
  const have = new Set(amountsIn(quote));
  return need.every((n) => have.has(n));
}

/** At least one date token in `value` must appear in the quote. */
function quoteCarriesDate(value: string, quote: string) {
  const need = dateTokensIn(value);
  if (need.length === 0) return false;
  const haveText = norm(quote);
  return need.some((n) => haveText.includes(n));
}

/** Collapse whitespace but keep case, so slices stay readable. */
function flatten(text: string) {
  return text.replace(/\s+/g, " ");
}


/** A document URL counts only if it was written on a page we actually fetched. */
function urlAppears(url: string, texts: string[]) {
  const target = url.trim().replace(/\/$/, "").toLowerCase();
  return texts.some((t) => t.toLowerCase().includes(target));
}

/** Progressively looser needles: a source rarely names a form exactly. */
function needlesFor(name: string): string[] {
  const full = flatten(name).toLowerCase().trim();
  const needles = [full];
  const noParens = full.replace(/\s*\([^)]*\)/g, "").trim();
  if (noParens && noParens !== full) needles.push(noParens);
  const words = noParens.split(" ").filter((w) => w.length > 2);
  if (words.length > 3) needles.push(words.slice(0, 3).join(" "));
  return needles.filter((n) => n.length >= 6);
}


/** Every markdown link on an official page: [label](url). */
function buildLinkIndex(texts: string[]): { label: string; url: string }[] {
  const index: { label: string; url: string }[] = [];
  const seen = new Set<string>();
  for (const text of texts) {
    for (const m of text.matchAll(/\[([^\]\n]{3,120})\]\((https?:\/\/[^\s)]+)\)/g)) {
      const label = flatten(m[1]).trim();
      const url = m[2].trim();
      if (!isOfficialUrl(url)) continue;
      const key = `${label.toLowerCase()}|${url.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      index.push({ label, url });
    }
  }
  return index;
}

/** Match a document to a link the page itself drew around that name. */
function linkForDocument(
  name: string,
  index: { label: string; url: string }[],
): string | null {
  const needles = needlesFor(name);
  for (const needle of needles) {
    const exact = index.find((l) => l.label.toLowerCase() === needle);
    if (exact) return exact.url;
  }
  for (const needle of needles) {
    const partial = index.find((l) => {
      const label = l.label.toLowerCase();
      return label.includes(needle) || needle.includes(label);
    });
    if (partial) return partial.url;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Claude                                                              */
/* ------------------------------------------------------------------ */

const CHECKLIST_TOOL: Anthropic.Tool = {
  name: "emit_checklist",
  description:
    "Return the ordered, sourced licensing checklist for this specific business.",
  input_schema: {
    type: "object",
    properties: {
      license_summary: {
        type: "string",
        description:
          "Two or three plain-English sentences on what this business needs and how the process runs.",
      },
      license_type: {
        type: "string",
        description:
          "Short name of the license this business most likely needs, e.g. 'Consumption on Premises — Restaurant'. Keep under 60 characters.",
      },
      steps: {
        type: "array",
        description: "Ordered steps, earliest first.",
        items: {
          type: "object",
          properties: {
            title: { type: "string", description: "Short imperative title." },
            outcome: {
              type: "string",
              description:
                "ONE sentence naming what the applicant will have in hand when this step is done.",
            },
            why_it_matters: {
              type: ["string", "null"],
              description:
                "ONE sentence, supported by evidence_quote. null if no source supports one.",
            },
            tasks: {
              type: "array",
              description:
                "The concrete things the applicant does for this step. 1-5 of them.",
              items: {
                type: "object",
                properties: {
                  id: {
                    type: "string",
                    description:
                      "Unique id across the whole checklist, e.g. 's2t1'.",
                  },
                  title: {
                    type: "string",
                    description:
                      "Plain verb first, e.g. 'Order the distance survey'.",
                  },
                  kind: {
                    type: "string",
                    enum: ["download", "draft", "commission", "gather", "confirm"],
                    description:
                      "download = a city-issued form with a real link. commission = needs a licensed or certified third party (survey, CPA statement, notarization) — NEVER draft. gather = something the applicant already owns. confirm = a question for an agency. draft = a letter or cover sheet writable from the intake answers.",
                  },
                  who: {
                    type: ["string", "null"],
                    description:
                      "Who performs it or who to contact. null unless a source states it.",
                  },
                  requirement_quote: {
                    type: "string",
                    description:
                      "VERBATIM passage from source_url's excerpt that requires this task.",
                  },
                  source_url: {
                    type: "string",
                    description: "URL copied EXACTLY from the retrieved sources.",
                  },
                  official_url: {
                    type: ["string", "null"],
                    description:
                      "ONLY for kind 'download': a direct link to the form, copied exactly from an excerpt. null for every other kind.",
                  },
                  checklist: {
                    type: "array",
                    items: { type: "string" },
                    description:
                      "ONLY for kind 'gather': what the document must show, per the source. Empty array otherwise.",
                  },
                  question: {
                    type: ["string", "null"],
                    description:
                      "ONLY for kind 'confirm': the exact question to put to the agency. null otherwise.",
                  },
                  depends_on: {
                    type: "array",
                    items: { type: "string" },
                    description: "Task ids that must happen first. Usually empty.",
                  },
                  unlocks: {
                    type: "array",
                    items: { type: "string" },
                    description: "Task ids this one unblocks. Usually empty.",
                  },
                },
                required: [
                  "id",
                  "title",
                  "kind",
                  "who",
                  "requirement_quote",
                  "source_url",
                  "official_url",
                  "checklist",
                  "question",
                  "depends_on",
                  "unlocks",
                ],
              },
            },
            fee: {
              type: ["string", "null"],
              description:
                "Fee exactly as stated by the source. null unless evidence_quote contains that exact number.",
            },
            agency: { type: "string", description: "Responsible office." },
            timing: {
              type: ["object", "null"],
              description:
                "ONLY when a source states a duration or wait. null otherwise — never estimate.",
              properties: {
                text: { type: "string", description: "The timing as stated." },
                quote: {
                  type: "string",
                  description: "VERBATIM passage containing that timing.",
                },
                source_url: { type: "string" },
              },
              required: ["text", "quote", "source_url"],
            },
            source_url: {
              type: "string",
              description: "URL copied EXACTLY from the retrieved sources.",
            },
            source_date: {
              type: ["string", "null"],
              description:
                "Year or date the source document itself states (e.g. '2026'). null if none.",
            },
            evidence_quote: {
              type: "string",
              description:
                "A short VERBATIM passage (10-45 words) copied character-for-character from the excerpt of source_url that supports this step. Must contain any fee or date you report.",
            },
          },
          required: [
            "title",
            "outcome",
            "why_it_matters",
            "tasks",
            "fee",
            "agency",
            "timing",
            "source_url",
            "source_date",
            "evidence_quote",
          ],
        },
      },
      next_deadline: {
        type: ["string", "null"],
        description: "Soonest hard date a source states that applies to this business. null otherwise.",
      },
      next_deadline_evidence: {
        type: ["object", "null"],
        description: "Verbatim support for next_deadline. null when next_deadline is null.",
        properties: {
          quote: { type: "string" },
          source_url: { type: "string" },
        },
        required: ["quote", "source_url"],
      },
      fee_schedule: {
        type: "array",
        description:
          "Rows of the annual license fee table that could apply to THIS business type, up to 8. Empty array if no source states a fee table.",
        items: {
          type: "object",
          properties: {
            label: {
              type: "string",
              description: "License type exactly as the table names it.",
            },
            amount: {
              type: "string",
              description: "That row's fee, e.g. '$5,000.00'.",
            },
            evidence_quote: {
              type: "string",
              description:
                "VERBATIM passage containing this row's label and amount.",
            },
            source_url: { type: "string" },
          },
          required: ["label", "amount", "evidence_quote", "source_url"],
        },
      },
      office_contact: {
        type: ["object", "null"],
        description:
          "Where the application is actually filed, when a source states it. null otherwise.",
        properties: {
          name: { type: "string" },
          address: { type: ["string", "null"] },
          phone: {
            type: ["string", "null"],
            description: "Phone number the page gives for this unit, if any.",
          },
          email: {
            type: ["string", "null"],
            description: "Email address the page gives for this unit, if any.",
          },
          hours: {
            type: ["string", "null"],
            description:
              "Walk-in or counter hours. If sources state different hours for different things (phone vs walk-in), use the one for filing in person and note the difference in verify_with_city.",
          },
          evidence_quote: {
            type: "string",
            description:
              "VERBATIM passage containing the address, phone and hours you report.",
          },
          source_url: { type: "string" },
        },
        required: [
          "name",
          "address",
          "phone",
          "email",
          "hours",
          "evidence_quote",
          "source_url",
        ],
      },
      verify_with_city: {
        type: "array",
        items: { type: "string" },
        description:
          "Anything unclear, conflicting, or address-specific the owner must confirm. One short sentence each.",
      },
    },
    required: [
      "license_summary",
      "license_type",
      "steps",
      "next_deadline",
      "next_deadline_evidence",
      "fee_schedule",
      "office_contact",
      "verify_with_city",
    ],
  },
};

const SYSTEM_PROMPT = `You are a licensing copilot for small restaurant and bar owners in Atlanta, Georgia. You turn retrieved official sources into an ordered, plain-English checklist.

HARD RULES:
- Only include a requirement if one of the RETRIEVED SOURCES supports it. If you know something from general knowledge but no source states it, leave it out.
- Every step carries a source_url copied exactly from the retrieved sources, and an evidence_quote copied VERBATIM, character for character, from that source's excerpt. Do not paraphrase, reorder, fix typos, or stitch together separate sentences in a quote. A quote that does not appear literally in the excerpt is a failure.
- NEVER report a fee unless evidence_quote contains that exact dollar amount. NEVER report a date or deadline unless evidence_quote contains that date. If the number is not in a quote you can copy, set the field to null.
- Never invent, estimate, or round a fee or a date.
- source_date: if the document states a year or effective date, record it. Otherwise null. If two sources conflict, use the most recent and add a sentence to verify_with_city naming the conflict.
- If something is unclear, missing, or sources conflict, do NOT guess: add a short sentence to verify_with_city.
- Personalize to the intake: renewal steps only for a renewal, new-application steps only for a new license, live-entertainment steps only when live entertainment is checked.
- Order steps the way the owner should actually do them, earliest first.
- Cover the whole path to a license in hand, including every stage the sources actually describe: zoning and distance checks, site documents, the NPU vote, filing on ATLBIZ, background clearances and fingerprinting, health/building/fire inspections, the public notice period, the License Review Board hearing, mayoral approval, printing the license, and the Georgia Department of Revenue state license (Georgia Tax Center forms, tax clearance, any surety bond). Leave out only the stages no source supports.

TASKS — every step splits into 1 to 5 things the applicant can act on today:
- Each task carries its own requirement_quote, copied VERBATIM from its source_url's excerpt. Same rule as evidence_quote: it must appear literally.
- outcome: ONE sentence naming what the applicant will have in hand once the step is done. why_it_matters: ONE sentence supported by the evidence, or null.
- Classify each task by who can actually do it:
  - "commission" — anything requiring a licensed or certified third party: a distance or certified survey, a CPA statement, anything notarized. NEVER classify these as "draft" or "download". We can only write the request that hires them.
  - "download" — a city or state issued form, and ONLY when an excerpt contains a direct link you can copy verbatim into official_url. No link, no "download".
  - "gather" — something the applicant already owns or can produce alone (a lease, a menu, photo ID). Put what it must show in checklist, taken from the source.
  - "confirm" — a question only an agency can answer. Put the exact question in question, and who to ask in who.
  - "draft" — a plain letter or cover sheet writable from the business name, address, entity type and application type.
- NEVER mark a certified, sealed or notarized document as "draft" or "download". We do not produce official forms or certified documents.
- Never state whether a location is or is not eligible, qualifies, or complies. Where eligibility is in question, write a "confirm" task that asks the agency and leave the answer to them.
- timing: ONLY when a source states a duration or wait, with a verbatim quote containing it. Never estimate how long anything takes. If no source states it, timing is null.
- Keep a step-specific fee ON its step: an application filing fee belongs on the filing step, a fingerprint fee on the fingerprint step. Do NOT move those into fee_schedule.
- fee_schedule is ONLY for the annual license fee table by license type. If a source lists one, copy the rows that could apply to this business. Each row needs its own verbatim quote containing that row's amount.
- office_contact: if a source states where the application is filed — office name, street address, phone, hours — record it with one verbatim quote containing those details.
- Aim for 6 to 10 steps. Do not pad.

You MUST answer by calling the emit_checklist tool. Do not reply with prose.`;

function buildUserMessage(intake: Intake, sources: SourceDoc[]) {
  const intakeBlock = [
    `Business name: ${intake.businessName}`,
    `Address: ${intake.address} (Atlanta, GA)`,
    `Business type: ${labelFor(BUSINESS_TYPES, intake.businessType)}`,
    `Entity type: ${labelFor(ENTITY_TYPES, intake.entityType)}`,
    `Application: ${intake.applicationType === "renewal" ? "RENEWAL of an existing license" : "NEW license"}`,
    `Live entertainment: ${intake.liveEntertainment ? "YES — include live entertainment requirements" : "NO — exclude all live entertainment requirements"}`,
  ].join("\n");

  const sourceBlock = sources
    .map(
      (s, i) =>
        `[${i + 1}]${s.pinned ? " (canonical page, full text)" : ""} ${s.title}\nURL: ${s.url}\nEXCERPT: ${s.content}`,
    )
    .join("\n\n---\n\n");

  return `THE BUSINESS:\n${intakeBlock}\n\nRETRIEVED SOURCES (${sources.length}):\n\n${sourceBlock}\n\nToday is ${new Date().toISOString().slice(0, 10)}. Build the checklist by calling emit_checklist.`;
}

function extractPayload(message: Anthropic.Message): Record<string, unknown> {
  const tool = message.content.find((c) => c.type === "tool_use");
  if (tool && tool.type === "tool_use") return tool.input as Record<string, unknown>;
  const text = message.content
    .filter((c) => c.type === "text")
    .map((c) => (c as Anthropic.TextBlock).text)
    .join("\n");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
    } catch {
      /* fall through */
    }
  }
  throw new Error("Claude did not return a checklist.");
}

function cleanNullable(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!s || /^(null|none|n\/?a|unknown|not stated)$/i.test(s)) return null;
  return s;
}

/**
 * Contact details are not fees or dates, so they verify against the whole
 * source page rather than a single quote — a phone number and the address
 * often sit in neighbouring sentences. Still fails closed.
 */
function keepIfInSource(
  value: unknown,
  quote: string,
  sourceText: string,
): string | null {
  const v = cleanNullable(value);
  if (!v) return null;
  const haystack = `${norm(quote)} ${norm(sourceText)}`;
  if (haystack.includes(norm(v))) return v;
  const digits = (x: string) => x.replace(/\D/g, "");
  if (digits(v).length >= 7 && digits(`${quote} ${sourceText}`).includes(digits(v))) {
    return v;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Build                                                               */
/* ------------------------------------------------------------------ */

export async function buildChecklist(
  intake: Intake,
  onProgress: OnProgress = () => {},
): Promise<ResearchResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set.");

  const sources = await gatherSources(intake, onProgress);
  if (sources.length === 0) {
    throw new Error(
      "No official sources came back from atlantapd.org, atlantaga.gov, or dor.georgia.gov. Nothing to build a checklist from.",
    );
  }

  const client = new Anthropic({ apiKey });
  const model = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

  // Streamed: the SDK refuses long non-streaming requests, and the task
  // model pushed the response past that ceiling. finalMessage() gives the
  // same assembled Message the non-streaming call returned.
  const promptChars = sources.reduce((n, d) => n + d.content.length, 0);
  console.log(
    `[research] prompt: ${sources.length} pages, ${promptChars} chars (~${Math.round(promptChars / 4)} tokens)`,
  );
  onProgress({ label: "Reading the requirements…", progress: 20 });

  // Streamed: the SDK refuses long non-streaming requests, and the task model
  // pushed the response past that ceiling. finalMessage() returns the same
  // assembled Message the non-streaming call gave us.
  const stream = client.messages
    .stream({
      model,
      max_tokens: 24000,
      system: SYSTEM_PROMPT,
      tools: [CHECKLIST_TOOL],
      // Some models reject a forced tool_choice; "auto" plus the system prompt
      // gets the tool call, and extractPayload falls back to raw JSON text.
      tool_choice: { type: "auto" },
      messages: [{ role: "user", content: buildUserMessage(intake, sources) }],
    });

  /*
   * Real generation progress: count the JSON actually written. We cannot know
   * the final length, so this saturates toward 88 rather than pretending to
   * know a total — it never stalls and never overshoots.
   */
  let written = 0;
  let lastSent = 20;
  stream.on("streamEvent", (event) => {
    if (event.type === "content_block_delta") {
      const delta = event.delta as { text?: string; partial_json?: string };
      written += (delta.partial_json ?? delta.text ?? "").length;
      const pct = 20 + 68 * (1 - Math.exp(-written / 16000));
      if (pct - lastSent >= 1) {
        lastSent = pct;
        onProgress({ label: "Writing your checklist…", progress: Math.round(pct) });
      }
    }
  });

  const message = await stream.finalMessage();

  console.log(
    `[research] stop_reason=${message.stop_reason} out_tokens=${message.usage.output_tokens} in_tokens=${message.usage.input_tokens}`,
  );
  onProgress({
    label: "Matching every line to a source quote…",
    progress: 92,
  });
  const raw = extractPayload(message);
  console.log(`[research] payload keys: ${Object.keys(raw).join(", ")} | steps: ${Array.isArray(raw.steps) ? raw.steps.length : "none"}`);
  const allTexts = sources.map((s) => s.content);
  const linkIndex = buildLinkIndex(allTexts);
  console.log(`[research] ${linkIndex.length} official links found on fetched pages`);
  const textByUrl = new Map(sources.map((s) => [s.url, s.content]));
  const verifyNotes: string[] = Array.isArray(raw.verify_with_city)
    ? raw.verify_with_city.map(String)
    : [];

  const steps: ResearchStep[] = [];
  for (const s of (Array.isArray(raw.steps) ? raw.steps : []) as Record<string, unknown>[]) {
    const url = typeof s.source_url === "string" ? s.source_url : "";
    const sourceText = textByUrl.get(url);
    const title = String(s.title ?? "").trim();

    // A URL we never retrieved is a fabrication, not a verification failure.
    if (!sourceText) {
      console.warn("[verify] dropped step citing unretrieved URL:", title, url);
      verifyNotes.push(
        `A step titled "${title}" cited a page we did not retrieve, so it was removed. Ask the city about it directly.`,
      );
      continue;
    }

    const quote = String(s.evidence_quote ?? "").trim();
    const verified = quoteAppears(quote, sourceText);
    const notes: string[] = [];
    if (!verified) {
      notes.push("The supporting quote could not be matched to the source page text.");
      console.warn("[verify] unverified quote on step:", title);
    }

    // Rule 5: no number without a quote carrying that number.
    let fee = cleanNullable(s.fee);
    if (fee && !(verified && quoteCarriesAmounts(fee, quote))) {
      notes.push(`A fee (${fee}) was reported without a verbatim quote containing that amount, so it was withheld.`);
      console.warn("[verify] stripped unsupported fee on step:", title, fee);
      fee = null;
    }

    let sourceDate = cleanNullable(s.source_date);
    if (sourceDate && !(verified && quoteCarriesDate(sourceDate, quote))) {
      sourceDate = null;
    }

    steps.push({
      title,
      outcome: String(s.outcome ?? "").trim(),
      // "sourced, or omit" — if the step itself didn't verify, drop it.
      why_it_matters: verified ? cleanNullable(s.why_it_matters) : null,
      tasks: buildTasks(s.tasks, textByUrl, linkIndex, agencyOf(s)),
      fee,
      agency: agencyOf(s),
      timing: buildTiming(s.timing, textByUrl),
      source_url: url,
      source_date: sourceDate,
      evidence_quote: quote,
      verified,
      verification_note: notes.length > 0 ? notes.join(" ") : null,
    });
  }

  if (steps.length === 0) {
    throw new Error("The research came back without any sourced steps. Try again.");
  }

  // Deadline gets the same treatment as a fee.
  let nextDeadline = cleanNullable(raw.next_deadline);
  if (nextDeadline) {
    const ev = raw.next_deadline_evidence as
      | { quote?: unknown; source_url?: unknown }
      | null
      | undefined;
    const evQuote = typeof ev?.quote === "string" ? ev.quote : "";
    const evUrl = typeof ev?.source_url === "string" ? ev.source_url : "";
    const evText = textByUrl.get(evUrl);
    const ok =
      !!evText && quoteAppears(evQuote, evText) && quoteCarriesDate(nextDeadline, evQuote);
    if (!ok) {
      console.warn("[verify] stripped unsupported deadline:", nextDeadline);
      verifyNotes.push(
        `A deadline (${nextDeadline}) was reported without a verbatim quote containing that date, so it was withheld. Confirm renewal dates with the city.`,
      );
      nextDeadline = null;
    }
  }

  // Fee table: each row stands or falls on its own quote.
  const feeSchedule: FeeScheduleRow[] = [];
  for (const row of (Array.isArray(raw.fee_schedule) ? raw.fee_schedule : []) as Record<
    string,
    unknown
  >[]) {
    const url = typeof row.source_url === "string" ? row.source_url : "";
    const text = textByUrl.get(url);
    const quote = String(row.evidence_quote ?? "").trim();
    const amount = cleanNullable(row.amount);
    const label = String(row.label ?? "").trim();
    if (!text || !label || !amount) continue;
    if (!quoteAppears(quote, text) || !quoteCarriesAmounts(amount, quote)) {
      console.warn("[verify] dropped unsupported fee row:", label, amount);
      continue;
    }
    feeSchedule.push({ label, amount, evidence_quote: quote, source_url: url });
  }

  // Filing office: keep only the fields the quote actually carries.
  let officeContact: OfficeContact | null = null;
  const oc = raw.office_contact as Record<string, unknown> | null | undefined;
  if (oc && typeof oc === "object") {
    const url = typeof oc.source_url === "string" ? oc.source_url : "";
    const text = textByUrl.get(url);
    const quote = String(oc.evidence_quote ?? "").trim();
    const name = String(oc.name ?? "").trim();
    if (text && name && quoteAppears(quote, text)) {
      officeContact = {
        name,
        address: keepIfInSource(oc.address, quote, text),
        phone: keepIfInSource(oc.phone, quote, text),
        email: keepIfInSource(oc.email, quote, text),
        hours: keepIfInSource(oc.hours, quote, text),
        source_url: url,
      };
      // The model sometimes withholds a phone or email that is plainly on the
      // page. Lift them verbatim from that same fetched page rather than guess.
      if (!officeContact.phone) {
        const m = text.match(
          /(?:phone|hotline|call|tel)[^.\n]{0,40}?(\(?\d{3}\)?[\s.-]?\d{3}[.-]\d{4})/i,
        );
        if (m) officeContact.phone = m[1].trim();
      }
      if (!officeContact.email) {
        const m = text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.(?:gov|org|com)/i);
        if (m) officeContact.email = m[0];
      }
    } else {
      console.warn("[verify] dropped unsupported office contact");
    }
  }

  // depends_on / unlocks may point at tasks that were dropped — prune them.
  const ids = new Set(steps.flatMap((s) => s.tasks.map((t) => t.id)));
  for (const step of steps) {
    for (const t of step.tasks) {
      t.depends_on = t.depends_on.filter((id) => ids.has(id) && id !== t.id);
      t.unlocks = t.unlocks.filter((id) => ids.has(id) && id !== t.id);
    }
  }

  const allTasks = steps.flatMap((s) => s.tasks);
  const byKind = allTasks.reduce<Record<string, number>>((acc, t) => {
    acc[t.kind] = (acc[t.kind] ?? 0) + 1;
    return acc;
  }, {});
  console.log(
    `[verify] ${allTasks.filter((t) => t.verified).length}/${allTasks.length} tasks quote-verified · ${JSON.stringify(byKind)} · ${allTasks.filter((t) => t.reclassified_from).length} reclassified`,
  );

  const unverified = steps.filter((s) => !s.verified).length;
  console.log(
    `[verify] ${steps.length - unverified}/${steps.length} steps verified · ${feeSchedule.length} fee rows · office contact: ${officeContact ? "yes" : "no"}`,
  );

  return {
    license_summary: String(raw.license_summary ?? "").trim(),
    license_type: String(raw.license_type ?? "Alcohol license").trim(),
    steps,
    next_deadline: nextDeadline,
    fee_schedule: feeSchedule,
    office_contact: officeContact,
    verify_with_city: verifyNotes,
    generated_at: new Date().toISOString(),
  };
}

function agencyOf(s: Record<string, unknown>) {
  return String(s.agency ?? "").trim();
}

/** Timing is a claim about the world: it needs a quote like a fee does. */
function buildTiming(
  rawTiming: unknown,
  textByUrl: Map<string, string>,
): SourcedTiming | null {
  if (!rawTiming || typeof rawTiming !== "object") return null;
  const t = rawTiming as Record<string, unknown>;
  const text = cleanNullable(t.text);
  const quote = String(t.quote ?? "").trim();
  const url = typeof t.source_url === "string" ? t.source_url : "";
  const sourceText = textByUrl.get(url);
  if (!text || !sourceText) return null;
  if (!quoteAppears(quote, sourceText)) {
    console.warn("[verify] stripped unsourced timing:", text);
    return null;
  }
  // The duration itself has to be inside the quote, not just nearby.
  const nq = norm(quote);
  const numbers = (text.match(/\d+/g) ?? []).filter((n) => nq.includes(n));
  const words = /(day|week|month|year|hour|business day|immediately)/i.test(text)
    ? /(day|week|month|year|hour|immediately)/i.test(quote)
    : false;
  if (numbers.length === 0 && !words) {
    console.warn("[verify] stripped timing not carried by its quote:", text);
    return null;
  }
  return { text, quote, source_url: url };
}

const CERTIFIED =
  /(certified|notariz|notary|sealed|licensed surveyor|cpa|public accountant|survey)/i;

/**
 * Tasks are the only thing the UI offers an action on, so each one is checked:
 * its quote must be real, its download link must be real, and a form we cannot
 * actually produce is never left classified as something we would produce.
 */
function checklistOf(entry: Record<string, unknown>) {
  return Array.isArray(entry?.checklist)
    ? (entry.checklist as unknown[]).map(String).join(" ")
    : "";
}

/**
 * Looking something up on the city's map is work Pour Up can simply do.
 * Only tagged where the task is to FIND the information — deciding whether a
 * use is permitted stays a question for the city.
 */
function toolFor(kind: TaskKind, title: string, checklist: string): TaskTool | null {
  const text = `${title} ${checklist}`;
  const aboutLookup = /\bNPU\b|zoning classification|land use code|neighborhood planning/i.test(text);
  const isFinding = kind === "gather" || /\b(look up|find|identify|determine)\b/i.test(title);
  return aboutLookup && isFinding ? "npu_zoning_lookup" : null;
}

function buildTasks(
  rawTasks: unknown,
  textByUrl: Map<string, string>,
  linkIndex: { label: string; url: string }[],
  agency: string,
): Task[] {
  if (!Array.isArray(rawTasks)) return [];
  const allTexts = [...textByUrl.values()];
  const tasks: Task[] = [];

  for (const entry of rawTasks as Record<string, unknown>[]) {
    const title = String(entry?.title ?? "").trim();
    const url = typeof entry?.source_url === "string" ? entry.source_url : "";
    const sourceText = textByUrl.get(url);
    if (!title || !sourceText) {
      if (title) console.warn("[verify] dropped task citing unretrieved URL:", title);
      continue;
    }

    const quote = String(entry?.requirement_quote ?? "").trim();
    const verified = quoteAppears(quote, sourceText);
    const notes: string[] = [];
    if (!verified) {
      notes.push("The requirement quote could not be matched to the source page text.");
    }

    let kind = (TASK_KINDS as readonly string[]).includes(String(entry?.kind))
      ? (String(entry?.kind) as TaskKind)
      : "confirm";
    let reclassifiedFrom: TaskKind | null = null;

    // Guardrail: we never produce a certified, sealed or notarized document.
    if ((kind === "draft" || kind === "download") && CERTIFIED.test(title)) {
      reclassifiedFrom = kind;
      kind = "commission";
      notes.push(
        "This needs a licensed or certified professional, so Pour Up only writes the request.",
      );
    }

    // official_url belongs to downloads alone, and must be a real retrieved link.
    let officialUrl = kind === "download" ? cleanNullable(entry?.official_url) : null;
    if (officialUrl && !isOfficialUrl(officialUrl)) officialUrl = null;
    if (officialUrl && !urlAppears(officialUrl, allTexts)) {
      console.warn("[verify] dropped unretrieved form link:", title, officialUrl);
      officialUrl = null;
    }
    if (kind === "download" && !officialUrl) {
      officialUrl = linkForDocument(title, linkIndex);
    }
    // "If no direct link exists, reclassify; never show No link found."
    if (kind === "download" && !officialUrl) {
      reclassifiedFrom = "download";
      kind = "confirm";
      notes.push("No official link for this form was found on a retrieved page.");
    }

    const question =
      kind === "confirm"
        ? (cleanNullable(entry?.question) ??
          `Where do I get ${title.replace(/^(download|get|obtain)\s+/i, "")}, and what does it have to show?`)
        : null;

    tasks.push({
      id: String(entry?.id ?? `t${tasks.length + 1}`).trim(),
      title,
      kind,
      who: cleanNullable(entry?.who) ?? (kind === "confirm" ? agency || null : null),
      requirement_quote: quote,
      source_url: url,
      official_url: kind === "download" ? officialUrl : null,
      checklist:
        kind === "gather" && Array.isArray(entry?.checklist)
          ? (entry.checklist as unknown[]).map(String)
          : [],
      question,
      depends_on: Array.isArray(entry?.depends_on)
        ? (entry.depends_on as unknown[]).map(String)
        : [],
      unlocks: Array.isArray(entry?.unlocks)
        ? (entry.unlocks as unknown[]).map(String)
        : [],
      verified,
      verification_note: notes.length > 0 ? notes.join(" ") : null,
      reclassified_from: reclassifiedFrom,
      tool: toolFor(kind, title, checklistOf(entry)),
    });
  }
  return tasks;
}

/* ------------------------------------------------------------------ */
/* Cache                                                               */
/* ------------------------------------------------------------------ */

const cache = new Map<string, ResearchResult>();

export function cacheKey(intake: Intake) {
  return JSON.stringify({
    n: intake.businessName.trim().toLowerCase(),
    a: intake.address.trim().toLowerCase(),
    b: intake.businessType,
    e: intake.entityType,
    t: intake.applicationType,
    l: intake.liveEntertainment,
  });
}

export async function getChecklist(
  intake: Intake,
  onProgress: OnProgress = () => {},
): Promise<ResearchResult> {
  const key = cacheKey(intake);
  const hit = cache.get(key);
  if (hit) {
    console.log("[research] cache hit");
    onProgress({ label: "Already checked — opening your checklist", progress: 100 });
    return { ...hit, cached: true };
  }
  const result = await buildChecklist(intake, onProgress);
  onProgress({ label: "Itemizing your requirements…", progress: 98 });
  cache.set(key, result);
  return result;
}

export { OFFICIAL_DOMAINS };

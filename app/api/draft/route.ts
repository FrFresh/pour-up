import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { BUSINESS_TYPES, ENTITY_TYPES, labelFor, type Intake } from "@/lib/types";

export const maxDuration = 60;

const SYSTEM = `You write short, professional letters for small business owners in Atlanta.

Write a letter to the Neighborhood Planning Unit (NPU) that introduces the business and requests review of its alcohol license application.

RULES:
- Use ONLY the facts given. Never invent an owner name, phone number, NPU letter, meeting date, hours, seating capacity, or anything else.
- For any fact you were not given, insert a bracketed placeholder in CAPS, e.g. [NPU LETTER, e.g. NPU-D], [MEETING DATE], [OWNER NAME], [PHONE], [EMAIL], [HOURS OF OPERATION], [SEATING CAPACITY].
- Keep it to roughly 250-320 words. Warm but businesslike. Short paragraphs.
- Structure: date line, NPU address block, salutation, who we are and where, what we are applying for, what we are asking of the NPU (time on the agenda / their review and recommendation), a line offering to answer questions, sign-off.
- Plain text only. No markdown, no headings, no bullet characters.
- Do not give legal advice or claim the license is approved.`;

export async function POST(request: Request) {
  let intake: Intake | null = null;
  let licenseType = "";
  try {
    const body = await request.json();
    intake = body?.intake ?? null;
    licenseType = typeof body?.licenseType === "string" ? body.licenseType : "";
  } catch {
    intake = null;
  }

  if (!intake?.businessName || !intake?.address) {
    return NextResponse.json(
      { error: "Business name and address are required." },
      { status: 400 },
    );
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY is not set." },
      { status: 500 },
    );
  }

  try {
    const client = new Anthropic({ apiKey });
    const message = await client.messages.create({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: 1500,
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            `Business name: ${intake.businessName}`,
            `Address: ${intake.address}`,
            `Business type: ${labelFor(BUSINESS_TYPES, intake.businessType)}`,
            `Entity type: ${labelFor(ENTITY_TYPES, intake.entityType)}`,
            `Application: ${intake.applicationType === "renewal" ? "renewal of an existing alcohol license" : "new alcohol license"}`,
            `Live entertainment: ${intake.liveEntertainment ? "yes" : "no"}`,
            licenseType ? `Likely license type: ${licenseType}` : "",
            `Today's date: ${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`,
            "",
            "Write the NPU letter.",
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
    });

    const letter = message.content
      .filter((c) => c.type === "text")
      .map((c) => (c as Anthropic.TextBlock).text)
      .join("\n")
      .trim();

    if (!letter) throw new Error("Claude returned an empty letter.");
    return NextResponse.json({ letter });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    console.error("[/api/draft] failed:", err);
    return NextResponse.json({ error: `Draft failed: ${msg}` }, { status: 502 });
  }
}

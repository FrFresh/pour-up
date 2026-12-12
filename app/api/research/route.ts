import { NextResponse } from "next/server";
import { getChecklist } from "@/lib/research";
import { EMPTY_INTAKE, type Intake } from "@/lib/types";

export const maxDuration = 300;

function parseIntake(body: unknown): Intake | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const businessName = String(b.businessName ?? "").trim();
  const address = String(b.address ?? "").trim();
  if (!businessName || !address) return null;
  return {
    ...EMPTY_INTAKE,
    businessName,
    address,
    businessType: (b.businessType as Intake["businessType"]) ?? "restaurant",
    entityType: (b.entityType as Intake["entityType"]) ?? "llc",
    applicationType: b.applicationType === "renewal" ? "renewal" : "new",
    liveEntertainment: Boolean(b.liveEntertainment),
  };
}

export async function POST(request: Request) {
  let intake: Intake | null = null;
  try {
    intake = parseIntake(await request.json());
  } catch {
    intake = null;
  }
  if (!intake) {
    return NextResponse.json(
      { error: "Business name and address are both required." },
      { status: 400 },
    );
  }

  try {
    const result = await getChecklist(intake);
    console.log(
      "[/api/research] result:",
      JSON.stringify(
        { ...result, steps: result.steps.length + " steps" },
        null,
        2,
      ),
    );
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[/api/research] failed:", err);
    return NextResponse.json(
      { error: `Research failed: ${message}` },
      { status: 502 },
    );
  }
}

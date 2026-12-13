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

/**
 * Streams newline-delimited progress events while the research runs, then a
 * final result (or error) line. The work takes over two minutes, so the client
 * needs real signal rather than a spinner guessing at it.
 */
export async function POST(request: Request) {
  let intake: Intake | null = null;
  try {
    intake = parseIntake(await request.json());
  } catch {
    intake = null;
  }
  if (!intake) {
    return Response.json(
      { error: "Business name and address are both required." },
      { status: 400 },
    );
  }

  const theIntake = intake;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (obj: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
        } catch {
          closed = true;
        }
      };

      try {
        const result = await getChecklist(theIntake, (event) =>
          send({ type: "progress", ...event }),
        );
        send({ type: "progress", label: "Ready", progress: 100 });
        send({ type: "result", result });
        console.log(
          `[/api/research] ${result.steps.length} steps · ${result.steps.reduce((n, s) => n + s.tasks.length, 0)} tasks${result.cached ? " (cached)" : ""}`,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        console.error("[/api/research] failed:", err);
        send({ type: "error", error: `Research failed: ${message}` });
      } finally {
        closed = true;
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store, no-transform",
      // Ask any proxy in front of us not to buffer the stream.
      "x-accel-buffering": "no",
    },
  });
}

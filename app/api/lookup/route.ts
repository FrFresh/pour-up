import { lookupAddress } from "@/lib/atlanta-gis";

export const maxDuration = 30;

export async function POST(request: Request) {
  let address = "";
  try {
    const body = await request.json();
    address = String(body?.address ?? "").trim();
  } catch {
    address = "";
  }
  if (!address) {
    return Response.json({ error: "An address is required." }, { status: 400 });
  }

  try {
    const result = await lookupAddress(address);
    console.log(
      `[lookup] ${address} -> ${result.found ? `NPU ${result.npu} · ${result.zoningClass}` : "no match"}`,
    );
    return Response.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[lookup] failed:", err);
    return Response.json(
      { error: `The city's map service did not answer: ${message}` },
      { status: 502 },
    );
  }
}

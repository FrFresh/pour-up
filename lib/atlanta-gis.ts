/**
 * The City of Atlanta publishes its own planning layers. Looking the address
 * up here means Pour Up answers "which NPU am I in?" instead of telling the
 * owner to go and find out.
 *
 * Facts only: the NPU letter, the neighbourhood, the zoning class the city
 * has on record. Whether that zoning permits this business is the city's
 * call, never ours.
 */
const BASE =
  "https://gis.atlantaga.gov/dpcd/rest/services/OpenDataService1/MapServer";

const LAYER = { address: 0, neighborhood: 3, npu: 4, overlay: 21, zoning: 22 };

export const GIS_SOURCE =
  "https://gis.atlantaga.gov/dpcd/rest/services/OpenDataService1/MapServer";

export type AddressLookup = {
  found: boolean;
  /** The address exactly as the city has it on file. */
  matchedAddress: string | null;
  zip: string | null;
  npu: string | null;
  neighborhood: string | null;
  zoningClass: string | null;
  /** Link to the ordinance section for that zoning class, when published. */
  zoningOrdinanceUrl: string | null;
  overlay: string | null;
  source: string;
  note: string | null;
};

const STREET_TYPES =
  /\b(RD|ROAD|ST|STREET|AVE|AVENUE|DR|DRIVE|BLVD|BOULEVARD|PL|PLACE|LN|LANE|CT|COURT|TER|TERRACE|PKWY|PARKWAY|CIR|CIRCLE|WAY|TRL|TRAIL|HWY|HIGHWAY|SQ|SQUARE)\b/g;
const QUADRANTS = /\b(NW|NE|SW|SE)\b/g;

/** "1100 Howell Mill Road NW, Atlanta…" -> { number: 1100, street: HOWELL MILL } */
function parseAddress(input: string) {
  const head = input.split(",")[0].trim().toUpperCase();
  const numberMatch = head.match(/^(\d+)\s+/);
  if (!numberMatch) return null;
  const street = head
    .slice(numberMatch[0].length)
    .replace(/\b(STE|SUITE|UNIT|APT|BLDG)\b.*$/i, "")
    .replace(STREET_TYPES, " ")
    .replace(QUADRANTS, " ")
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!street) return null;
  return { number: numberMatch[1], street };
}

function esc(value: string) {
  return value.replace(/'/g, "''");
}

async function query(layer: number, params: Record<string, string>) {
  const url = `${BASE}/${layer}/query?${new URLSearchParams({ f: "json", ...params })}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`City GIS returned ${res.status}`);
  const json = (await res.json()) as {
    features?: { attributes: Record<string, unknown>; geometry?: { x: number; y: number } }[];
    spatialReference?: unknown;
    error?: { message?: string };
  };
  if (json.error) throw new Error(json.error.message ?? "City GIS error");
  return json;
}

export async function lookupAddress(address: string): Promise<AddressLookup> {
  const empty: AddressLookup = {
    found: false,
    matchedAddress: null,
    zip: null,
    npu: null,
    neighborhood: null,
    zoningClass: null,
    zoningOrdinanceUrl: null,
    overlay: null,
    source: GIS_SOURCE,
    note: null,
  };

  const parsed = parseAddress(address);
  if (!parsed) {
    return { ...empty, note: "That does not look like a street address." };
  }

  // Exact street-name match first, then a looser match on the full address.
  let point = await query(LAYER.address, {
    where: `ADDRNUM='${esc(parsed.number)}' AND ADDR_SN='${esc(parsed.street)}'`,
    outFields: "FULLADDR,ZIPCODE",
    returnGeometry: "true",
    resultRecordCount: "1",
  });
  if (!point.features?.length) {
    point = await query(LAYER.address, {
      where: `FULLADDR LIKE '${esc(parsed.number)} ${esc(parsed.street)}%'`,
      outFields: "FULLADDR,ZIPCODE",
      returnGeometry: "true",
      resultRecordCount: "1",
    });
  }

  const feature = point.features?.[0];
  if (!feature?.geometry) {
    return {
      ...empty,
      note: "The city's address layer has no record at that address. Check the street number and spelling, or ask the Office of Zoning & Development directly.",
    };
  }

  const geometry = JSON.stringify({
    x: feature.geometry.x,
    y: feature.geometry.y,
    spatialReference: point.spatialReference,
  });
  const spatial = {
    geometry,
    geometryType: "esriGeometryPoint",
    inSR: JSON.stringify(point.spatialReference),
    spatialRel: "esriSpatialRelIntersects",
    outFields: "*",
    returnGeometry: "false",
  };

  const [npu, neighborhood, zoning, overlay] = await Promise.all([
    query(LAYER.npu, spatial).catch(() => null),
    query(LAYER.neighborhood, spatial).catch(() => null),
    query(LAYER.zoning, spatial).catch(() => null),
    query(LAYER.overlay, spatial).catch(() => null),
  ]);

  const attr = (r: Awaited<ReturnType<typeof query>> | null, key: string) => {
    const value = r?.features?.[0]?.attributes?.[key];
    return typeof value === "string" && value.trim() ? value.trim() : null;
  };

  const zoneDesc = attr(zoning, "ZONEDESC");
  return {
    found: true,
    matchedAddress: String(feature.attributes.FULLADDR ?? "").trim() || null,
    zip: String(feature.attributes.ZIPCODE ?? "").trim() || null,
    npu: attr(npu, "NAME"),
    neighborhood: attr(neighborhood, "NAME"),
    zoningClass: attr(zoning, "ZONECLASS"),
    zoningOrdinanceUrl: zoneDesc?.startsWith("http") ? zoneDesc : null,
    overlay: attr(overlay, "ZONEDESC") ?? attr(overlay, "ZONECLASS"),
    source: GIS_SOURCE,
    note: null,
  };
}

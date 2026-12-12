/**
 * EDIT ME.
 *
 * Canonical pages fetched in full (Tavily extract) on every research run,
 * in addition to whatever search turns up. Add or remove URLs freely —
 * nothing else needs to change.
 */
export const PINNED_SOURCES: string[] = [
  "https://www.atlantapd.org/business/alcohol-licenses",
  "https://www.atlantapd.org/business/alcohol-licenses/renew-your-alcohol-license",
  "https://www.atlantapd.org/business/license-and-permits-unit",
  "https://www.atlantaga.gov/doing-business/licenses-permits",
  "https://dor.georgia.gov/alcohol/apply-license-sell-alcohol",
  "https://www.atlantaga.gov/government/departments/city-planning/neighborhood-planning-units",
];

/**
 * Official domains. Any search result outside this list is dropped before
 * Claude ever sees it. Subdomains count (citycouncil.atlantaga.gov is fine).
 */
export const OFFICIAL_DOMAINS: string[] = [
  "atlantapd.org",
  "atlantaga.gov",
  "dor.georgia.gov",
];

export function isOfficialUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return OFFICIAL_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

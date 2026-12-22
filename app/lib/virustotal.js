// Looks up URLs in VirusTotal. It only reads existing reports and never submits a URL for scanning.
const VT_URL = 'https://www.virustotal.com/api/v3/urls/';
const VT_TIMEOUT = 6000;

// The free VirusTotal plan allows 4 lookups a minute, so one analysis never uses more than that.
export const VT_MAX_LOOKUPS = 4;

// VirusTotal identifies a URL by its base64url text without the "=" padding.
export function vtUrlId(url) {
  const bytes = new TextEncoder().encode(url);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function vtVerdict(stats) {
  const malicious = stats?.malicious || 0;
  const suspicious = stats?.suspicious || 0;
  const total = ['malicious', 'suspicious', 'harmless', 'undetected'].reduce((n, k) => n + (stats?.[k] || 0), 0);
  let verdict = 'clean';
  if (total === 0) verdict = 'unknown';
  else if (malicious >= 2) verdict = 'malicious';
  else if (malicious + suspicious >= 1) verdict = 'suspicious';
  return { verdict, malicious, suspicious, total };
}

// The final page matters most, then the first link, then the hops in between.
export function pickUrls(urls, max = VT_MAX_LOOKUPS) {
  const ordered = [urls[urls.length - 1], ...urls.slice(0, -1)].filter(Boolean);
  return [...new Set(ordered)].slice(0, max);
}

async function lookup(url, apiKey, fetchFn) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), VT_TIMEOUT);
  try {
    const res = await fetchFn(VT_URL + vtUrlId(url), {
      headers: { 'x-apikey': apiKey },
      signal: controller.signal,
    });
    if (res.status === 404) return { url, verdict: 'not_found' };
    if (res.status === 429) return { url, verdict: 'rate_limited' };
    if (!res.ok) return { url, verdict: 'error' };
    const data = await res.json();
    return { url, ...vtVerdict(data?.data?.attributes?.last_analysis_stats) };
  } catch {
    return { url, verdict: 'error' };
  } finally {
    clearTimeout(timer);
  }
}

// Returns null when no key is set, so the rest of the app works without VirusTotal.
export async function checkVirusTotal(urls, apiKey, fetchFn = fetch) {
  if (!apiKey) return null;
  return Promise.all(pickUrls(urls).map((u) => lookup(u, apiKey, fetchFn)));
}

/**
 * The parts of kilncad.com's tracking that don't need Cloudflare, so they can be tested in Node.
 *
 * What is counted, and why it stays anonymous: the page, the country Cloudflare reports for the connection, the host
 * of the referring site, phone or computer, and the campaign tags of the link that brought the visitor (utm_*). No
 * IP address, no full user agent, no cookie, no identifier: two visits by the same person can't be linked.
 */

export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];

/** Kiln's checkout in Polar. Polar stores utm_* query parameters on the checkout and copies them to the order. */
export const CHECKOUT_URL = "https://buy.polar.sh/polar_cl_GDj52VPguqC9DmMQJPz9iQPRoVMMkLn7F7eCy0KYW7Z";


/** Clicks that leave the site, counted on their way out. */
export const EXITS = {
  "/buy": "buy",
  "/download/windows": "download",
  "/download/windows-zip": "download_zip",
};

// A campaign tag is short, plain text: anything else is dropped rather than stored or passed on.
const TAG = /^[\w.\-+ %]{1,100}$/;

/** The campaign tags in a set of query parameters, or null when there are none. */
export function campaignTags(searchParams) {
  if (!searchParams) return null;
  const tags = {};
  for (const key of UTM_KEYS) {
    const value = searchParams.get(key);
    if (value && TAG.test(value)) tags[key] = value.slice(0, 100);
  }
  return Object.keys(tags).length ? tags : null;
}

/** Campaign tags of this request: its own query, else the page it was clicked from (same-site referrer). */
export function requestCampaign(url, referrer, siteHost) {
  const own = campaignTags(url.searchParams);
  if (own) return own;
  try {
    const from = new URL(referrer);
    if (from.host === siteHost) return campaignTags(from.searchParams);
  } catch {
    // No referrer, or not a URL.
  }
  return null;
}

/** Adds the campaign tags to a URL (for links within the site and the checkout). */
export function withCampaign(href, tags, base) {
  if (!tags) return href;
  const url = new URL(href, base);
  for (const [key, value] of Object.entries(tags)) if (!url.searchParams.has(key)) url.searchParams.set(key, value);
  return url.origin === new URL(base).origin ? `${url.pathname}${url.search}${url.hash}` : url.toString();
}

/**
 * Whether a path is a page people read (counted as a view): /, a folder (/parts/wall-hook/), a .html file, or a
 * pretty URL without an extension (/download). Files (styles, images, fonts, STL downloads) and the exits aren't.
 */
export function isPage(path) {
  if (Object.prototype.hasOwnProperty.call(EXITS, path)) return false;
  const last = path.split("/").pop();
  return last === "" || last.endsWith(".html") || !last.includes(".");
}

/** Whether a link on the site points at another page of the site or at a counted exit (so it should keep the tags). */
export function keepsCampaign(href) {
  if (!href || href.startsWith("#") || href.startsWith("mailto:")) return false;
  if (/^[a-z]+:/i.test(href) || href.startsWith("//")) return false;
  const path = href.split(/[?#]/)[0];
  // Relative links are resolved against the site root for this check; any page or counted exit keeps the tags.
  const absolute = new URL(path || "/", "https://kilncad.com/x/").pathname;
  if (Object.prototype.hasOwnProperty.call(EXITS, absolute) || Object.prototype.hasOwnProperty.call(EXITS, path)) return true;
  return isPage(absolute) && !absolute.startsWith("/source");
}

/** The referring site's host, or "direct"; our own site counts as "internal". */
export function referrerHost(referrer, siteHost) {
  if (!referrer) return "direct";
  try {
    const host = new URL(referrer).host.toLowerCase();
    return host === siteHost ? "internal" : host.slice(0, 100);
  } catch {
    return "direct";
  }
}

/** Phone or computer, from the user agent, which is not stored. Bots and link previews aren't counted at all. */
export function visitor(userAgent) {
  const ua = userAgent || "";
  if (/bot|crawl|spider|slurp|preview|facebookexternalhit|meta-externalagent|curl|wget|python|headless|lighthouse/i.test(ua)) return null;
  return /Mobi|Android|iPhone|iPad/i.test(ua) ? "phone" : "computer";
}

/** One counted event, in Workers Analytics Engine's shape. blob order is the dataset's schema: keep it stable. */
export function dataPoint({ kind, path, tags, country, referrer, device }) {
  const t = tags || {};
  return {
    indexes: [t.utm_campaign || "(none)"],
    blobs: [kind, path, t.utm_source || "", t.utm_medium || "", t.utm_campaign || "", t.utm_content || "", t.utm_term || "", country || "", referrer || "", device || ""],
    doubles: [1],
  };
}

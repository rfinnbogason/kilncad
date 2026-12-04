/**
 * kilncad.com: the static site (site/) behind a small Worker that counts page views and clicks on Download and Buy
 * without cookies (site-worker/tracking.mjs says what is counted), and keeps an ad's campaign tags with the visitor:
 * links between pages carry them, and Buy hands them to Polar's checkout so each order shows which ad led to it.
 *
 * Published with Wrangler from C:\kilncad-build\site-deploy (scripts/release.mjs does it). EVENTS is a Workers
 * Analytics Engine dataset; without the binding the site works the same and nothing is counted.
 */
import { CHECKOUT_URL, EXITS, dataPoint, isPage, keepsCampaign, referrerHost, requestCampaign, visitor, withCampaign } from "./tracking.mjs";

function count(env, request, kind, path, tags) {
  const device = visitor(request.headers.get("user-agent"));
  if (!device || !env.EVENTS) return;
  const siteHost = new URL(request.url).host;
  try {
    env.EVENTS.writeDataPoint(
      dataPoint({ kind, path, tags, country: request.cf?.country, referrer: referrerHost(request.headers.get("referer"), siteHost), device }),
    );
  } catch {
    // Counting must never break the site.
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // www.kilncad.com -> kilncad.com, keeping the path and the campaign tags.
    if (url.hostname === "www.kilncad.com") {
      url.hostname = "kilncad.com";
      return Response.redirect(url.toString(), 301);
    }
    const path = url.pathname;
    const tags = requestCampaign(url, request.headers.get("referer"), url.host);

    if (path === "/buy") {
      count(env, request, EXITS[path], path, tags);
      return new Response(null, { status: 302, headers: { Location: withCampaign(CHECKOUT_URL, tags, url.origin), "Cache-Control": "no-store" } });
    }

    const response = await env.ASSETS.fetch(request);
    if (Object.prototype.hasOwnProperty.call(EXITS, path)) {
      count(env, request, EXITS[path], path, tags);
      return response;
    }
    if (!isPage(path) || request.method !== "GET" || !(response.headers.get("content-type") || "").includes("text/html")) return response;

    count(env, request, "view", path, tags);
    if (!tags) return response;
    // Arrived from a tagged link: carry the tags on the site's own links, so a later Buy still knows the ad.
    return new HTMLRewriter()
      .on("a[href]", {
        element(link) {
          const href = link.getAttribute("href");
          if (keepsCampaign(href)) link.setAttribute("href", withCampaign(href, tags, url.origin));
        },
      })
      .transform(response);
  },
};

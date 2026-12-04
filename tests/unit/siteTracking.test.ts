import { describe, expect, it } from "vitest";
import { campaignTags, dataPoint, isPage, keepsCampaign, referrerHost, requestCampaign, visitor, withCampaign } from "../../site-worker/tracking.mjs";

const SITE = "kilncad.com";
const BASE = "https://kilncad.com";

describe("kilncad.com tracking", () => {
  it("reads campaign tags and drops anything that isn't a plain tag", () => {
    const tags = campaignTags(new URLSearchParams("utm_source=facebook&utm_campaign=launch_hook&utm_content=<script>&gclid=x"));
    expect(tags).toEqual({ utm_source: "facebook", utm_campaign: "launch_hook" });
    expect(campaignTags(new URLSearchParams("a=1"))).toBeNull();
  });

  it("takes the tags from the page a click came from, on this site only", () => {
    const url = new URL("https://kilncad.com/buy");
    expect(requestCampaign(url, "https://kilncad.com/?utm_source=facebook&utm_campaign=c1", SITE)).toEqual({ utm_source: "facebook", utm_campaign: "c1" });
    expect(requestCampaign(url, "https://evil.test/?utm_source=facebook", SITE)).toBeNull();
    expect(requestCampaign(new URL("https://kilncad.com/buy?utm_source=ig"), "https://kilncad.com/?utm_source=facebook", SITE)).toEqual({ utm_source: "ig" });
  });

  it("adds the tags to the checkout and to the site's own links", () => {
    const tags = { utm_source: "facebook", utm_campaign: "c1" };
    expect(withCampaign("https://buy.polar.sh/polar_cl_X", tags, BASE)).toBe("https://buy.polar.sh/polar_cl_X?utm_source=facebook&utm_campaign=c1");
    expect(withCampaign("download.html#start", tags, BASE)).toBe("/download.html?utm_source=facebook&utm_campaign=c1#start");
    expect(withCampaign("/buy", null, BASE)).toBe("/buy");
  });

  it("keeps tags only on links within the site and on counted exits", () => {
    for (const href of ["/buy", "download.html", "./", "/download/windows", "support.html", "/parts/", "/parts/wall-hook/", "../shelf-bracket/"]) expect(keepsCampaign(href)).toBe(true);
    for (const href of ["#how", "mailto:support@kilncad.com", "https://github.com/x", "//x.test", "img/a.png", "/source", "/parts/wall-hook/wall-hook.stl"]) expect(keepsCampaign(href)).toBe(false);
  });

  it("counts pages, not files", () => {
    for (const path of ["/", "/download", "/parts/", "/parts/wall-hook/", "/index.html"]) expect(isPage(path)).toBe(true);
    for (const path of ["/style.css", "/img/kiln-icon.svg", "/parts/wall-hook/wall-hook.stl", "/buy", "/download/windows"]) expect(isPage(path)).toBe(false);
  });

  it("stores only the referring site's name, and no people", () => {
    expect(referrerHost("https://www.facebook.com/some/path?fbclid=123", SITE)).toBe("www.facebook.com");
    expect(referrerHost("https://kilncad.com/support", SITE)).toBe("internal");
    expect(referrerHost(null, SITE)).toBe("direct");
    expect(visitor("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile")).toBe("phone");
    expect(visitor("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140")).toBe("computer");
    expect(visitor("facebookexternalhit/1.1")).toBeNull();
    const point = dataPoint({ kind: "view", path: "/", tags: { utm_campaign: "c1" }, country: "CA", referrer: "direct", device: "phone" });
    expect(point.blobs).toEqual(["view", "/", "", "", "c1", "", "", "CA", "direct", "phone"]);
    expect(JSON.stringify(point)).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
  });
});

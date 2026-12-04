import { describe, expect, it } from "vitest";
import { funnel, markdownTable, metaSpend } from "../../scripts/marketing/metrics.mjs";

const events = [
  { kind: "view", source: "facebook", campaign: "launch_hooks", content: "video_a", n: 400 },
  { kind: "view", source: "facebook", campaign: "launch_hooks", content: "image_b", n: 100 },
  { kind: "download", source: "facebook", campaign: "launch_hooks", content: "video_a", n: 40 },
  { kind: "buy", source: "facebook", campaign: "launch_hooks", content: "video_a", n: 12 },
  { kind: "view", source: "", campaign: "", content: "", n: 50 },
  { kind: "view", source: "test", campaign: "selfcheck", content: "", n: 3 },
];
const orders = [
  { source: "facebook", campaign: "launch_hooks", content: "video_a", net: 15.99, refunded: 0, currency: "USD" },
  { source: "facebook", campaign: "launch_hooks", content: "video_a", net: 15.99, refunded: 15.99, currency: "USD" },
  { source: "", campaign: "", content: "", net: 15.99, refunded: 0, currency: "USD" },
];

describe("marketing metrics", () => {
  it("builds the funnel per campaign and leaves out our own test visits", () => {
    const rows = funnel(events, orders, { launch_hooks: 40 }, "campaign");
    const hooks = rows.find((r) => r.key === "launch_hooks");
    expect(hooks).toMatchObject({ visits: 500, downloads: 40, buyClicks: 12, orders: 2, spend: 40 });
    expect(hooks?.revenue).toBeCloseTo(31.98);
    expect(rows.find((r) => r.key === "(none)")).toMatchObject({ visits: 50, orders: 1 });
    expect(rows.some((r) => r.key === "selfcheck")).toBe(false);
  });

  it("splits by ad and works out cost per order and return", () => {
    const rows = funnel(events, orders, { "launch_hooks|video_a": 30 }, "ad");
    const table = markdownTable(rows, "By ad", "Ad");
    expect(table).toContain("| launch_hooks › video_a | 400 | 40 | 12 | 2 | 0.5% | $31.98 | $15.99 | $30.00 | $15.00 | 1.07x |");
  });

  it("reads spend from a Meta Ads Manager export", () => {
    const csv = 'Campaign name,Ad name,"Amount spent (CAD)",Reach\nlaunch_hooks,video_a,"1,234.50",900\nlaunch_hooks,image_b,10,100\n';
    const spend = metaSpend(csv);
    expect(spend.byCampaign.launch_hooks).toBeCloseTo(1244.5);
    expect(spend.byAd["launch_hooks|video_a"]).toBeCloseTo(1234.5);
  });
});

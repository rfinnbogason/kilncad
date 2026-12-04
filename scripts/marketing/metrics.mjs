#!/usr/bin/env node
/**
 * Kiln's marketing numbers, per campaign and per ad:
 *   visits -> download clicks -> Buy clicks -> orders -> revenue, and cost per order when ad spend is given.
 *
 *   npm run metrics                          last 30 days
 *   npm run metrics -- --days 7
 *   npm run metrics -- --meta-csv ads.csv    add spend from a Meta Ads Manager export (by campaign and by ad)
 *   npm run metrics -- --spend launch_hooks=50 --spend launch_demo=25
 *   npm run metrics -- --out report.md       also write the tables to a Markdown file
 *
 * Reads two read-only tokens (never commit them): from the environment, or from %USERPROFILE%\.kiln-release\metrics.env
 * with lines KEY=value:
 *   CLOUDFLARE_ANALYTICS_TOKEN  Cloudflare API token with "Account Analytics: Read" (dash > My Profile > API Tokens)
 *   POLAR_ORDERS_TOKEN          Polar organization access token with only the orders:read scope (Settings > Access Tokens)
 * Either may be missing: the report then leaves out that half.
 *
 * Where the numbers come from: kilncad.com counts visits and clicks without cookies (site-worker/tracking.mjs) into
 * Cloudflare's Workers Analytics Engine dataset kiln_site; Polar stores each order's utm_* tags (the site passes them
 * to the checkout). Campaigns are matched on utm_campaign, ads on utm_content.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ACCOUNT = "4c6fc208fa845dc8ccc85887f00991a0";
const POLAR_ORG = "6b11e59a-3a8d-4c25-9221-dd37f7d871ba";
const DATASET = "kiln_site";
// Visits from our own checks, never counted.
const IGNORED_SOURCES = new Set(["test"]);

export function loadTokens(env = process.env, file = join(homedir(), ".kiln-release", "metrics.env")) {
  const tokens = { cloudflare: env.CLOUDFLARE_ANALYTICS_TOKEN, polar: env.POLAR_ORDERS_TOKEN };
  if (existsSync(file)) {
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const match = /^\s*([A-Z_]+)\s*=\s*(.+?)\s*$/.exec(line);
      if (!match) continue;
      if (match[1] === "CLOUDFLARE_ANALYTICS_TOKEN") tokens.cloudflare ||= match[2];
      if (match[1] === "POLAR_ORDERS_TOKEN") tokens.polar ||= match[2];
    }
  }
  return tokens;
}

/** Site events from Analytics Engine, as rows { kind, source, campaign, content, n }. */
async function siteEvents(token, days) {
  const sql = `SELECT blob1 AS kind, blob3 AS source, blob5 AS campaign, blob6 AS content, SUM(_sample_interval) AS n
    FROM ${DATASET} WHERE timestamp > NOW() - INTERVAL '${days}' DAY
    GROUP BY kind, source, campaign, content FORMAT JSON`;
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/analytics_engine/sql`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: sql,
  });
  if (!response.ok) throw new Error(`Cloudflare answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
  const body = await response.json();
  return (body.data ?? []).map((row) => ({ ...row, n: Number(row.n) }));
}

/** Paid orders from Polar since `days` ago, as rows { campaign, content, source, net, refunded }. */
async function polarOrders(token, days) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const orders = [];
  for (let page = 1; page < 100; page++) {
    const url = `https://api.polar.sh/v1/orders/?organization_id=${POLAR_ORG}&created_after=${encodeURIComponent(since)}&limit=100&page=${page}`;
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
    if (!response.ok) throw new Error(`Polar answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
    const body = await response.json();
    for (const order of body.items ?? []) {
      if (!["paid", "refunded", "partially_refunded"].includes(order.status)) continue;
      const meta = order.metadata ?? {};
      orders.push({
        source: String(meta.utm_source ?? ""),
        campaign: String(meta.utm_campaign ?? ""),
        content: String(meta.utm_content ?? ""),
        net: (order.net_amount ?? 0) / 100,
        refunded: (order.refunded_amount ?? 0) / 100,
        currency: String(order.currency ?? "usd").toUpperCase(),
      });
    }
    const pages = body.pagination?.max_page ?? 1;
    if (page >= pages) break;
  }
  return orders;
}

/** Spend per campaign and per ad from a Meta Ads Manager CSV export ("Campaign name", "Ad name", "Amount spent ..."). */
export function metaSpend(csvText) {
  const rows = parseCsv(csvText);
  const header = rows.shift() ?? [];
  const col = (test) => header.findIndex((name) => test(name.toLowerCase()));
  const campaignCol = col((n) => n === "campaign name");
  const adCol = col((n) => n === "ad name");
  const spendCol = col((n) => n.startsWith("amount spent"));
  if (campaignCol < 0 || spendCol < 0) throw new Error('The Meta export needs the columns "Campaign name" and "Amount spent".');
  const byCampaign = {};
  const byAd = {};
  for (const row of rows) {
    const spend = Number(String(row[spendCol] ?? "").replace(/[^\d.-]/g, "")) || 0;
    const campaign = row[campaignCol] ?? "";
    byCampaign[campaign] = (byCampaign[campaign] ?? 0) + spend;
    if (adCol >= 0) byAd[`${campaign}|${row[adCol] ?? ""}`] = (byAd[`${campaign}|${row[adCol] ?? ""}`] ?? 0) + spend;
  }
  return { byCampaign, byAd };
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((v) => v !== "")) rows.push(row);
  return rows;
}

/** The funnel per key ("campaign" or "campaign|ad"): visits, downloads, buy clicks, orders, revenue, spend. */
export function funnel(events, orders, spend, by) {
  const key = (row) => (by === "ad" ? `${row.campaign || "(none)"}|${row.content || "(none)"}` : row.campaign || "(none)");
  const table = {};
  const line = (k) => (table[k] ??= { key: k, visits: 0, downloads: 0, buyClicks: 0, orders: 0, revenue: 0, refunds: 0, spend: 0 });
  for (const event of events) {
    if (IGNORED_SOURCES.has(event.source)) continue;
    const row = line(key(event));
    if (event.kind === "view") row.visits += event.n;
    else if (event.kind === "download" || event.kind === "download_zip") row.downloads += event.n;
    else if (event.kind === "buy") row.buyClicks += event.n;
  }
  for (const order of orders) {
    if (IGNORED_SOURCES.has(order.source)) continue;
    const row = line(key(order));
    row.orders += 1;
    row.revenue += order.net;
    row.refunds += order.refunded;
  }
  for (const [k, amount] of Object.entries(spend ?? {})) line(by === "ad" ? k : k).spend += amount;
  return Object.values(table).sort((a, b) => b.revenue - a.revenue || b.visits - a.visits);
}

const pct = (part, whole) => (whole > 0 ? `${((100 * part) / whole).toFixed(1)}%` : "-");
const money = (n) => `$${n.toFixed(2)}`;

export function markdownTable(rows, title, label) {
  const total = rows.reduce(
    (t, r) => ({ ...t, visits: t.visits + r.visits, downloads: t.downloads + r.downloads, buyClicks: t.buyClicks + r.buyClicks, orders: t.orders + r.orders, revenue: t.revenue + r.revenue, refunds: t.refunds + r.refunds, spend: t.spend + r.spend }),
    { key: "Total", visits: 0, downloads: 0, buyClicks: 0, orders: 0, revenue: 0, refunds: 0, spend: 0 },
  );
  const lines = [
    `### ${title}`,
    "",
    `| ${label} | Visits | Downloads | Buy clicks | Orders | Visit→order | Revenue (net) | Refunds | Spend | Cost/order | Return |`,
    "|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|",
  ];
  for (const r of [...rows, total]) {
    const name = r.key === "Total" ? "**Total**" : r.key.replace("|", " › ");
    lines.push(
      `| ${name} | ${r.visits} | ${r.downloads} | ${r.buyClicks} | ${r.orders} | ${pct(r.orders, r.visits)} | ${money(r.revenue)} | ${money(r.refunds)} | ${r.spend ? money(r.spend) : "-"} | ${r.spend && r.orders ? money(r.spend / r.orders) : "-"} | ${r.spend ? `${(r.revenue / r.spend).toFixed(2)}x` : "-"} |`,
    );
  }
  return lines.join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const days = Math.max(1, Math.min(90, Number(option("--days") ?? 30)));
  const tokens = loadTokens();
  if (!tokens.cloudflare && !tokens.polar) {
    console.error("No tokens. Put CLOUDFLARE_ANALYTICS_TOKEN and POLAR_ORDERS_TOKEN in %USERPROFILE%\\.kiln-release\\metrics.env (see the top of this script).");
    process.exit(1);
  }

  let spendByCampaign = {};
  let spendByAd = {};
  const csv = option("--meta-csv");
  if (csv) ({ byCampaign: spendByCampaign, byAd: spendByAd } = metaSpend(readFileSync(csv, "utf8")));
  args.forEach((arg, i) => {
    if (arg === "--spend") {
      const [campaign, amount] = String(args[i + 1] ?? "").split("=");
      if (campaign && amount) spendByCampaign[campaign] = (spendByCampaign[campaign] ?? 0) + Number(amount);
    }
  });

  const [events, orders] = await Promise.all([
    tokens.cloudflare ? siteEvents(tokens.cloudflare, days) : Promise.resolve([]),
    tokens.polar ? polarOrders(tokens.polar, days) : Promise.resolve([]),
  ]);
  const currencies = [...new Set(orders.map((o) => o.currency))];
  const report = [
    `## Kiln marketing, last ${days} days (${new Date().toISOString().slice(0, 10)})`,
    "",
    !tokens.cloudflare ? "_No Cloudflare token: visits and clicks are missing._\n" : "",
    !tokens.polar ? "_No Polar token: orders and revenue are missing._\n" : "",
    currencies.length > 1 ? `_Orders in several currencies (${currencies.join(", ")}): revenue adds them as they are._\n` : "",
    markdownTable(funnel(events, orders, spendByCampaign, "campaign"), "By campaign", "Campaign"),
    "",
    markdownTable(funnel(events, orders, spendByAd, "ad"), "By ad", "Campaign › ad"),
    "",
    "Revenue is Polar's net amount (after discounts, before tax and Polar's fees). Return = revenue ÷ spend.",
  ].filter((part) => part !== "").join("\n");
  console.log(report);
  const out = option("--out");
  if (out) writeFileSync(out, `${report}\n`);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

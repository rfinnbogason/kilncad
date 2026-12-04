# Kiln's website

Plain HTML and CSS, no build step. Open `index.html` through any static web server to preview it.

| File | Page |
|---|---|
| `index.html` | Home: what Kiln is, how it works, pricing, questions |
| `download.html` | Windows download, first start, updating |
| `support.html` | Common problems and how to reach support |
| `privacy.html` | Privacy note (**draft**, have it checked) |
| `refunds.html` | Refund policy: 14 days, no reason needed (decided 2026-12-03) |
| `_redirects` | Short links: `/buy`, `/source`, `/download/windows` |

The fonts (Sora and Inter, SIL Open Font License) and images are in the folder, so the site loads nothing from other companies. The screenshots show a real part built in Kiln through its MCP tools.

## Before it goes live

1. **Domain.** Done 2026-12-03: kilncad.com, registered at Cloudflare; the site is hosted on Cloudflare. The app's address is `DEFAULT_SITE` in `apps/web/src/lib/kilnSite.ts`. It is a Cloudflare Worker with static assets named `kiln-site`, serving kilncad.com and www.kilncad.com; publish changes with `npx wrangler deploy` from a folder holding a `wrangler.jsonc` whose `assets.directory` is this folder (keep it outside the repo: Wrangler run inside the repo tries to rewrite package.json for Next.js). `.assetsignore` keeps this README off the site.
2. **Support email.** support@kilncad.com, forwarded by Cloudflare Email Routing.
3. **Store.** Done 2026-12-03: `/buy` points at the Kiln product's checkout link in Polar (Catalog > Checkout Links > Website Buy button), and the licence-key benefit allows 3 activations. Once the site is live, add its address to the checkout link as the return URL.
4. **Source repository.** Done 2026-12-03: https://github.com/rfinnbogason/kilncad, published as a clean snapshot (one commit, no private notes). The app's `DEFAULT_SOURCE` in `kilnSite.ts` points at it; the new-version check reads its releases.
5. **Releases.** For each version, publish a GitHub release tagged `v<version>` and attach the zip from `npm run desktop -- --zip` a second time under the name `Kiln-windows-x64.zip`. That fixed name is what `/download/windows` points at.
6. **Privacy note.** Have `privacy.html` checked, then remove its "Draft" box.

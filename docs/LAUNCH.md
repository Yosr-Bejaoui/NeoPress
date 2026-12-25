# NeoPress Launch Checklist (GitHub Pages)

This guide covers publishing `site/dist` to GitHub Pages, configuring a custom domain with HTTPS, and setting repository secrets and variables.

## 1. Enable GitHub Pages (GitHub Actions source)
1. Open the repository on GitHub and go to **Settings → Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. The workflow `.github/workflows/deploy-site.yml` runs automatically after **Embed and cluster stories** succeeds, and can also be triggered manually via **Actions → Deploy public site to GitHub Pages → Run workflow**.

## 2. Custom Domain DNS Records
Configure DNS at your domain registrar/DNS provider (remove any conflicting root or wildcard records).

### Option A: Apex domain (e.g. `example.com`)
Create four `A` records (IPv4) with host `@` (or blank):
- `185.199.108.153`
- `185.199.109.153`
- `185.199.110.153`
- `185.199.111.153`

GitHub also recommends four `AAAA` records (IPv6) with host `@` (or blank):
- `2606:50c0:8000::153`
- `2606:50c0:8001::153`
- `2606:50c0:8002::153`
- `2606:50c0:8003::153`

### Option B: `www` subdomain (e.g. `www.example.com`)
Create a `CNAME` record:
- **Host / Name**: `www`
- **Value / Target**: `<user>.github.io` (or `<org>.github.io`, without the repository name)

> Reference: GitHub Docs — *Managing a custom domain for your GitHub Pages site* (`docs.github.com`).

## 3. Enforce HTTPS
1. After DNS propagates, go to **Settings → Pages**.
2. Under **Custom domain**, enter your domain (or set the `SITE_CNAME` variable so the build writes `site/dist/CNAME`).
3. Once GitHub verifies DNS and provisions the TLS certificate, check **Enforce HTTPS**.

## 4. Repository Secrets & Variables
Set these in **Settings → Secrets and variables → Actions**.

### Secrets
- `MONGODB_URI` — MongoDB connection string used by fetch, embed/cluster, summarize, build, digest, and freshness jobs.
- `GEMINI_API_KEY` — Google Gemini API key for embeddings and grounded summaries.
- `CONTACT_EMAIL` — Contact/corrections email displayed on the public Contact page (`mailto:`).
- `TELEGRAM_BOT_TOKEN` — Bot token used for the daily digest and failure alerts.
- `TELEGRAM_CHAT_ID` — Destination chat/channel ID for the daily digest.
- `TELEGRAM_ALERT_CHAT_ID` — Destination chat ID for pipeline failure and freshness alerts.
- `ANALYTICS_SNIPPET_URL` — (Optional) Plausible/Umami-style script URL; omit to disable analytics.
- `ANALYTICS_DOMAIN` — (Optional) Domain attribute for the analytics snippet.

### Variables
- `SITE_URL` — Public origin URL without trailing slash (e.g. `https://<user>.github.io` for project site, or `https://example.com` for custom domain).
- `SITE_BASE_PATH` — Base path for project sites (e.g. `/NeoPress/`), or `/` when using a custom domain.
- `SITE_CNAME` — (Optional) Custom domain written to `site/dist/CNAME` (e.g. `www.example.com` or `example.com`). Leave empty when using `<user>.github.io/<repo>/`.
- `SITE_NOINDEX` — Defaults to `"false"` in the deploy workflows so production is indexable. Set to `"true"` in repository variables while staging (adds `<meta name="robots" content="noindex">` and `Disallow: /`).

## 5. Pre-launch verification
1. Trigger **Deploy public site to GitHub Pages** manually once.
2. Run `cd server && npm run check:live -- <published-url>` and confirm every row is `PASS`.
3. Verify the Telegram digest dry-run (`npm run digest:telegram -- --dry-run`) before enabling live posts.
4. Set `SITE_NOINDEX=false` when ready to allow indexing, then redeploy.

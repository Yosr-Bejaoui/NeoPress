# NeoPress

Bilingual (Arabic RTL / French LTR) news aggregation platform focused on Tunisia, technology, and world news. NeoPress ingests public RSS feeds, clusters related reports into multi-source stories, optionally generates strictly verified summaries, and publishes a static public site with a daily Telegram digest.

## How the pipeline works

```mermaid
flowchart LR
  Fetch["Fetch RSS feeds"] --> Embed["Embed items"]
  Embed --> Cluster["Cluster into stories"]
  Cluster --> Summarize["Summarize & verify"]
  Summarize --> Build["Build static site (site/dist)"]
  Build --> Deploy["Deploy (GitHub Pages)"]
  Cluster --> Digest["Daily Telegram digest"]
  Fetch --> Freshness["Freshness & failure alerts"]
```

- **Fetch** (`.github/workflows/fetch-feeds.yml`): Collects new items from active RSS sources into MongoDB.
- **Embed & Cluster** (`.github/workflows/embed-cluster.yml`): Embeds items and groups related coverage into `Story` records (`embed:items`, `cluster:stories -- --write`).
- **Summarize** (`summarize:stories`): Generates neutral Arabic/French summaries and verifies every claim against the source titles and snippets with deterministic checks and a verifier model.
- **Build site** (`build:site`): Generates static Arabic (RTL) and French (LTR) pages, section views (`tunisia`, `tech`, `world`), `404.html`, RSS feed, `sitemap.xml`, `robots.txt`, optional `CNAME`, and a minimal headline search index into `site/dist`.
- **Deploy** (`.github/workflows/deploy-site.yml`): Publishes `site/dist` to GitHub Pages after **Embed and cluster stories** succeeds (or via `workflow_dispatch`). See [docs/LAUNCH.md](docs/LAUNCH.md) for Pages setup, custom domain DNS records, HTTPS, and required secrets/variables.
- **Telegram Digest** (`.github/workflows/digest-telegram.yml`): Posts the daily top 8 Tunisia stories (minimum 3, default language `ar`) at `17:00 UTC` (`18:00` Tunis) with duplicate protection per `(dateKey, language)`.
- **Monitoring & Alerts** (`.github/workflows/freshness.yml`): Checks every 3 hours (`20 */3 * * *`) that the newest `FeedItem` is at most 3 hours old and the newest `Story` is at most 6 hours old. All workflows send rate-limited failure alerts (max 1 per workflow per hour) to `TELEGRAM_ALERT_CHAT_ID`.

## Content rules

- **Links only, no republished excerpts**: Public pages never display full article bodies or RSS snippets (`snippet`). Every story links directly to the original articles (`rel="noopener noreferrer"`).
- **Source-terms gating (`summaryAllowed`)**: Each source defaults to `summaryAllowed: false` (currently enabled only for Voice of America). Stories containing items from disallowed sources remain headline-only.
- **Headline-only safety rules**:
  - Tunisian `politics` and `justice_security` stories are always headline-only.
  - `health` stories require trusted sources (`healthTrusted: true`).
  - Stories with cluster cohesion below `0.88` remain headline-only.
  - Only verified summaries (`status: "ok"` and `verified: true`) passing all grounding checks (numbers, proper nouns/years, length, script, URLs, verifier) are rendered. All others show the headline, a `"Headline and links only"` label, `"Headline from <outlet>"` (earliest source), and `"Read at the sources"`.

## Repository structure

```text
site/               Static public site generator (build.js, styles.css, check.js)
server/             Pipeline scripts, Mongoose models, Express API
client/             Admin dashboard (React + Tailwind CSS)
docs/LAUNCH.md      GitHub Pages deployment & custom domain checklist
.github/workflows/  Scheduled fetch, embed/cluster, deploy, digest, and freshness jobs
```

## Scripts

### Pipeline & site (`cd server`)

```bash
npm run seed:sources                 # Seed RSS sources (add -- --sync-flags to sync active/summaryAllowed)
npm run fetch:feeds                  # Fetch active RSS feeds
npm run embed:items                  # Generate embeddings for FeedItem documents
npm run cluster:stories -- --write   # Cluster related items into Story records
npm run summarize:stories            # Generate and verify grounded summaries
npm run build:site                   # Build static site into site/dist
npm run check:summary                # Run summary grounding & routing unit checks
npm run check:site                   # Run offline static site fixture checks (incl. non-root base path)
npm run digest:telegram -- --dry-run # Preview daily Tunisia Telegram digest (ar/fr)
npm run check:freshness              # Check newest FeedItem (<=3h) and Story (<=6h)
npm run check:live -- <url>          # Verify deployed site HTTP 200 and no leaked data/tokens
```

### API & admin dashboard

```bash
# Server (cd server)
npm start            # Start Express API
npm run dev          # Start Express API with nodemon
npm run setup:db     # Initialize MongoDB connection
npm run seed:admin   # Provision admin from DEFAULT_ADMIN_* env vars

# Client (cd client)
npm start            # Start development server
npm run build        # Build for production
npm test             # Run tests
```

## Configuration

See [docs/LAUNCH.md](docs/LAUNCH.md) for the full list of GitHub Actions secrets and variables. Key static-site variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `SITE_URL` | `https://neopress.example` | Canonical public origin URL (no trailing slash) |
| `SITE_BASE_PATH` | `/` | Base path for GitHub Pages project sites (e.g. `/NeoPress/`) |
| `SITE_NOINDEX` | `true` | Adds `<meta name="robots" content="noindex">` and `Disallow: /` until set to `false` |
| `SITE_CNAME` | *(empty)* | When set, writes `site/dist/CNAME` for a custom domain |

## Security

- Never commit `.env` files, API keys, or credentials; admin accounts must be provisioned through environment variables.
- Static output excludes MongoDB IDs, embeddings, error logs, source snippets, and internal `FetchLog` data.
- Express API uses JWT authentication, Helmet headers, CORS configuration, request validation, and rate limiting.

## License

ISC

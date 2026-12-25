<p align="center">
  <img src="client/public/og-image.jpg" alt="NeoPress — Bilingual News Aggregation Platform" width="760" />
</p>

<h1 align="center">NeoPress</h1>

<p align="center">
  <strong>Production-grade bilingual (Arabic RTL / French LTR) news aggregation platform, verification pipeline, and editorial newsroom.</strong>
</p>

<p align="center">
  <a href="https://yosr-bejaoui.github.io/NeoPress/"><strong>Live Site</strong></a> ·
  <a href="#engineering-highlights">Engineering Highlights</a> ·
  <a href="#pipeline-architecture">Architecture</a> ·
  <a href="#design-system">Design System</a> ·
  <a href="docs/LAUNCH.md">Launch Guide</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Live-GitHub%20Pages-1E3A8A?style=flat-square&logo=githubpages&logoColor=white" alt="GitHub Pages" />
  <img src="https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/Node.js-22-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 22" />
  <img src="https://img.shields.io/badge/MongoDB-Mongoose%208-47A248?style=flat-square&logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/AI-Gemini%20Embeddings%20%26%20Verification-0F0F0E?style=flat-square" alt="Gemini" />
  <img src="https://img.shields.io/badge/License-ISC-6B7280?style=flat-square" alt="ISC License" />
</p>

---

## Executive Summary

Reading breaking news across Tunisian and international outlets usually means juggling Arabic, French, and English sites full of duplicate headlines. **NeoPress** solves that with an end-to-end automated pipeline that ingests RSS feeds every 30 minutes, groups related coverage into multi-source story clusters using vector embeddings, enforces strict copyright and factual-grounding gates before any summary is published, and serves readers through **two unified editorial surfaces**:

1. **Zero-backend public edition** (`site/`) — statically generated AR (RTL) and FR (LTR) pages deployed automatically to GitHub Pages.
2. **Full-stack web app & editorial newsroom** (`client/` + `server/`) — Express API + React 19 SPA with live search, source moderation, feed health monitoring, analytics, and contact review.

---

## Engineering Highlights

| Area | What I Engineered |
| --- | --- |
| **Multilingual Clustering** | Vector-embedding pipeline (`embed:items` → `cluster:stories`) linking related Arabic, French, and English articles into coherent multi-source stories with a `>= 0.88` cosine similarity threshold. |
| **Grounded Verification** | Deterministic checks (numbers, proper nouns/years, length, script, URLs) plus a verifier model pass and strict `summaryAllowed` publisher-terms gating — eliminating unverified text and copyright risk. |
| **Automated Operations** | 6 GitHub Actions workflows handling 30-min RSS ingestion, clustering, cover-image enrichment, Pages deploys, deduplicated daily Telegram digests, 3-hour freshness monitoring, failure alerts, and PR CI checks. |
| **Security & Reliability** | Outbound image/article fetching validates `http`/`https`, inspects every redirect hop, blocks private/loopback/link-local IPs, and caps timeouts & response bytes. Static builds run automated leak checks before publishing. |

---

## Design System

Both the React app and the static GitHub Pages site share one cohesive editorial design language — warm archival paper (`#F7F5F0` light default), obsidian dark mode (`#0F0F0E`), lapis accents (`#1E3A8A` / `#8BB2FF`), serif **Fraunces** masthead, and bilingual **Plus Jakarta Sans / IBM Plex Sans Arabic** typography.

<p align="center">
  <img src="docs/design-system.svg" alt="NeoPress Dual-Theme Editorial Design System & Front Page Layout" width="100%" />
</p>

> Live reader experience: **[yosr-bejaoui.github.io/NeoPress](https://yosr-bejaoui.github.io/NeoPress/)** — supports Arabic RTL & French LTR switching, dark/light toggle, keyboard search (`/`), Daily Brief (`01–05`), Multi-Source Spotlight, and graceful monogram fallbacks for missing publisher photos.

---

## Pipeline Architecture

<p align="center">
  <img src="docs/pipeline-flow.svg" alt="NeoPress Automated End-to-End Pipeline Architecture" width="100%" />
</p>

| Workflow | Schedule / Trigger | Responsibility |
| --- | --- | --- |
| `fetch-feeds.yml` | Every 30 min (`7,37 * * * *`) | Ingests active RSS sources into MongoDB |
| `embed-cluster.yml` | After `Fetch RSS feeds` | Embeds items, clusters stories, summarizes, enriches images, builds `site/dist` |
| `deploy-site.yml` | After `Embed and cluster stories` | Enriches missing cover images, builds, and deploys to GitHub Pages |
| `digest-telegram.yml` | Daily `17:00 UTC` | Posts top 8 Tunisia stories to Telegram with duplicate protection |
| `freshness.yml` | Every 3 hours | Alerts if newest `FeedItem` > 3h or `Story` > 6h old |
| `ci.yml` | Push / PR to `main` | Runs syntax checks, static leak checks, and production client build |

---

## Editorial Integrity & Safety Rules

- **Links only, no republished bodies**: Public pages never display raw RSS snippets or full article text. Every story attributes outlets and links straight to the originals (`rel="noopener noreferrer"`).
- **Source-terms gating (`summaryAllowed`)**: New sources default to `false`; summaries are only generated when explicitly permitted.
- **Headline-only guardrails**: Tunisian `politics` and `justice_security` stories stay headline-only; `health` stories require `healthTrusted: true`; clusters below `0.88` cohesion stay headline-only.
- **Static leak prevention**: `site/check.js` asserts zero MongoDB IDs, embeddings, raw snippets, unverified summaries, internal logs, or API keys appear in `site/dist`.

---

## Repository Structure

```text
.github/workflows/   Scheduled pipeline, Pages deploy, Telegram digest, freshness & CI
client/              React 19 + Tailwind CSS public SPA & editorial newsroom dashboard
docs/                Launch guide (LAUNCH.md) & README architecture/design visuals
server/              Express API, Mongoose models, controllers, utils & pipeline scripts
site/                Zero-dependency static site generator (build.js, styles.css, check.js)
render.yaml          Render web-service deployment blueprint
```

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Static Public Site** | Node.js ESM generator, CSS design tokens, Fraunces / Plus Jakarta Sans / IBM Plex Sans Arabic |
| **Frontend & Admin** | React 19, React Router 7, Tailwind CSS, Axios, Lucide Icons |
| **Backend API** | Node.js, Express 4, Helmet, CORS, Rate Limiting, Express Validator, JWT, bcryptjs, Winston |
| **Data & AI** | MongoDB (Mongoose 8), Google Gemini (`@google/genai`) embeddings & grounded verification |
| **DevOps** | GitHub Actions, GitHub Pages, Render, Telegram Bot API |

---

## Getting Started

```bash
# 1. Install server & client dependencies
npm run install-all

# 2. Configure environment variables
cp .env.example .env

# 3. Start full-stack app (API + built React SPA on http://localhost:3000)
npm run dev
```

| Command | Scope | Purpose |
| --- | --- | --- |
| `npm run lint` | root | Syntax-checks server/site modules and runs offline static site checks |
| `npm run build` | root | Builds the React frontend (`client/build`) |
| `npm run fetch:feeds` | `server/` | Fetches active RSS feeds into MongoDB |
| `npm run embed:items` | `server/` | Computes embeddings for new `FeedItem` records |
| `npm run cluster:stories -- --write` | `server/` | Groups related items into `Story` documents |
| `npm run summarize:stories` | `server/` | Generates and verifies permitted AR/FR summaries |
| `npm run enrich:images` | `server/` | Populates missing `Story.imageUrl` fields safely |
| `npm run build:site` | `server/` | Generates static AR/FR output in `site/dist` |
| `npm run check:freshness` | `server/` | Checks newest `FeedItem` / `Story` age thresholds |
| `npm run check:live -- <url>` | `server/` | Verifies deployed static site status and zero leaked data |
| `npm run seed:admin` | `server/` | Provisions an admin account from `DEFAULT_ADMIN_*` env vars |

See **[docs/LAUNCH.md](docs/LAUNCH.md)** for full GitHub Pages setup, DNS/HTTPS instructions, and required repository secrets/variables.

---

## Author

Built and maintained by **Yosr Bejaoui** — [GitHub](https://github.com/Yosr-Bejaoui) · [Live Project](https://yosr-bejaoui.github.io/NeoPress/)

## License

ISC — see `package.json`.

# NeoPress Repository Audit

Scope: static inspection of the repository files and directory listing only. No project code, tests, builds, or deployment commands were run. Secret values are intentionally omitted. A file existing in this workspace does not by itself prove it is tracked or deployed.

## 1. OVERVIEW

- NeoPress is a React single-page site with a public article view and a client-side protected editorial dashboard (`client/src/App.js`, `client/src/pages/MainView.jsx`, `client/src/pages/Dashboard.jsx`).
- The public landing page reads articles from the backend's MongoDB-backed article API. It does not display the live provider results directly (`client/src/pages/MainView.jsx`, `client/src/services/api.js`).
- News is fetched on demand from external news APIs through unauthenticated Express routes; there is no RSS poller or scheduled ingestion job (`server/routes/news.js`, `server/controllers/newsController.js`, `server/utils/newsAggregator.js`).
- An editor can select fetched news and request a long-form AI article. Generated output is saved as a draft Article document for later review (`client/src/components/ArticleGeneration.jsx`, `server/controllers/articleController.js`).
- The backend also has admin login/registration, article CRUD, engagement counters, and aggregate dashboard analytics (`server/routes/`, `server/controllers/`).
- The source code does not establish that the advertised service is currently deployed or that a production domain is active (`render.yaml`, `README.md`).

**Languages, frameworks, package managers, runtime**

- JavaScript / JSX; Node.js with ES modules on the server (`server/package.json`); React SPA (`client/package.json`).
- Express 4, Mongoose 8, MongoDB driver, Winston, JWT, bcrypt, Helmet, express-rate-limit, and Google Generative AI client are declared server dependencies (`server/package.json`).
- React 19, React Router 7, Create React App / `react-scripts` 5, Axios, and Lucide are declared client dependencies (`client/package.json`). Tailwind directives and a Tailwind config exist, but `tailwindcss` is not a direct dependency in `client/package.json` (`client/src/index.css`, `client/tailwind.config.js`, `client/package.json`).
- npm is indicated by the root and nested `package.json` files and npm lockfiles. No Yarn lockfile was found (`package-lock.json`, `client/package-lock.json`, `server/package-lock.json`).
- Root declares Node `>=18.0.0` and npm `>=9.0.0`; there is no exact runtime pin in the inspected configuration (`package.json`). Actual deployed runtime version: UNKNOWN.

**Repository structure (annotated, 2–3 levels)**

```text
.
├── README.md                 Project claims, endpoint list, setup notes
├── package.json              Root scripts and runtime minimums
├── render.yaml               Render web-service configuration
├── client/
│   ├── package.json          React app manifest and scripts
│   ├── public/               SPA HTML and static public assets
│   ├── build/                Existing generated SPA build output
│   └── src/
│       ├── App.js, pages/    Client routes and page views
│       ├── components/      Public, dashboard, and editor UI
│       ├── services/        HTTP API client
│       ├── context/, hooks/ UI state and data hooks
│       └── index.css        Tailwind directives / styling
└── server/
    ├── package.json          Express API manifest and scripts
    ├── index.js              API startup, DB connection, static hosting
    ├── config/               News-provider settings
    ├── controllers/          API request handlers
    ├── middleware/           Auth, validation, security, limits, logging
    ├── models/               Mongoose Article and Admin schemas
    ├── routes/               News, article, analytics, auth routes
    ├── utils/                News aggregation, Gemini, DB index helpers
    └── logs/                 Existing local log files (contents not inspected)
```

`client/node_modules/` and `server/node_modules/` are present in the workspace; they are dependency directories, not application source. Two lockfiles are present.

## 2. DATA MODEL

**Database and access**

- MongoDB, accessed through Mongoose. The server connects from `server/index.js`; connection selection is `MONGODB_URI` with a `MONGO_URI` fallback. Local setup scripts also use a local `neopress` database fallback (`server/index.js`, `server/setup-mongo.js`, `server/seed-admin.js`).
- No DynamoDB, RDS, SQL schema, filesystem-backed content store, or other application database is defined in the inspected code.
- The two Mongoose models are `Article` and `Admin`; embedded subdocuments are not separately modeled (`server/models/Article.js`, `server/models/Admin.js`).

**Models**

- **Article** (`server/models/Article.js`): `title` String (required, trimmed); `content` String (required); `summary` String; `tags` String array; `category` required enum; `region` required enum defaulting to `International`; `status` enum (`draft`, `pending`, `published`, `rejected`) defaulting to `draft`; `image` String; `images[]` of `{url, caption, alt}`; `sourceUrl` and `sourceName` Strings; `publishedAt` Date; `views`, `likes`, `shares` Numbers defaulting to 0; `metadata` containing AI flags/provider, original news title, nested generation settings (`tone`, `language`, `category`), regeneration count and time; `resources[]` of `{title, url, type}`; SEO fields `metaDescription`, `metaKeywords[]`, and `slug`; nested `author`, `reviewedBy`, and `approvedBy` fields; and `analytics` (`readTime`, `wordCount`, nested comments/reactions counters). Mongoose timestamps add `createdAt` and `updatedAt` (`server/models/Article.js:3-194`).
- Article indexes: unique+sparse slug index; text index on title/content/tags; compound category/status, region/status, category/region/status; createdAt and publishedAt descending (`server/models/Article.js:180-237`). Startup index code also creates engagement, AI metadata, status/date, and Admin email/isActive indexes. It first drops all Article collection indexes (`server/utils/database.js:8-58`).
- **Admin** (`server/models/Admin.js`): required `fullName` String, required unique lowercase/trimmed `email` String, required `password` String (bcrypt hash in save hook), `role` enum limited to `admin`, `isActive` Boolean default true, and `createdAt` Date (`server/models/Admin.js:4-20`). Email uniqueness is also ensured in DB index setup (`server/utils/database.js:53-54`).
- **Relations:** no explicit Article↔Admin or Article↔Source foreign-key/reference relation. Author/reviewer/approver values are embedded. No model stores a source catalog, raw feed item collection, story cluster, or separate summary record.

**Comparison with target model**

| Target | What exists | Missing / differs |
|---|---|---|
| `Source(name, url, rss_url, language, region, category, source_type)` | Five API provider definitions have a display name/base URL and environment-backed key (`server/utils/newsAggregator.js:4-38`). | No Source model or durable source records; no RSS URL; no stored language/region/category/source_type per source. |
| `Article(raw item)` | News responses are normalized in memory to title, description, summary, content, URL, image, publication date, publisher name, author, and API source (`server/utils/newsAggregator.js:41-143`). Article documents store editorial content plus source URL/name. | Fetched raw items are not persisted by ingestion; no provider item ID, source reference, or raw payload field. |
| `Story(cluster of articles)` | None. | No Story schema, clustering, article membership, or canonical event record. |
| `Summary(text, language, story_id, created_at)` | Article has a `summary` String; generated language is recorded under `metadata.generationSettings.language` (`server/models/Article.js:13-15, 106-128`). | No separate Summary model, story reference, summary-level timestamp, or story-level cache. Summary is attached to one Article. |

Article regions are a broad enum such as `Local`, `MENA`, and `International`, not the target's `tunisia/world`; categories are editorial categories, not source metadata (`server/models/Article.js:25-51`).

## 3. NEWS INGESTION

**Sources and endpoints**

No RSS feeds or fixed publisher/source catalog are configured. These are provider integrations; the actual publisher names and article URLs are returned dynamically by the APIs. Each provider configuration is marked enabled in code and requires its own environment variable (`server/utils/newsAggregator.js:4-38`).

| Provider | API base URL / endpoints used | Fetch language | Region configured | Category configured |
|---|---|---|---|---|
| NewsAPI | `https://newsapi.org/v2` (`/everything`, `/top-headlines`) | English (`language=en`) | No fixed region; query text can request Tunisia/MENA/world | Optional API category or query; calls are formed in `server/utils/newsAggregator.js:153-168` |
| GNews | `https://gnews.io/api/v4` (`/search`, `/top-headlines`) | English (`lang=en`) | No fixed region | Optional category/query; `server/utils/newsAggregator.js:189-204` |
| NewsData.io | `https://newsdata.io/api/1` (`/news`) | English (`language=en`) | No fixed region | Optional category/query; `server/utils/newsAggregator.js:225-240` |
| The Guardian | `https://content.guardianapis.com` (`/search`) | No explicit language parameter in the request | No fixed region | Search query only; `server/utils/newsAggregator.js:267-282` |
| Currents API | `https://api.currentsapi.services/v1` (`/search`, `/latest-news`) | English (`language=en`) | No fixed region | Query-driven; the category argument is not used in its request construction (`server/utils/newsAggregator.js:295-309`) |

The `rateLimit` figures in the provider definitions are configuration annotations; the aggregator does not enforce per-provider quotas locally (`server/utils/newsAggregator.js:4-38`).

**Triggering and persistence**

- Fetching is request-driven. `/api/news` endpoints call the aggregator when requested; the article-generation UI requests several news endpoints when fetching news (`server/routes/news.js:38-49`, `server/controllers/newsController.js`, `client/src/components/ArticleGeneration.jsx:179-205`).
- No cron, EventBridge, Lambda schedule, or polling interval was found. Fetch cadence: no fixed schedule; it occurs when the UI/API is used.
- Aggregated provider articles are returned to the caller but not saved by the aggregator. Only a separate authenticated AI generation request persists a generated draft Article (`server/utils/newsAggregator.js:393-493`, `server/controllers/articleController.js:590-799`).

**Filtering, duplicates, and errors**

- Deduplication exists only within an aggregation response and is based on normalized-title Levenshtein similarity greater than `0.8`, not URL (`server/utils/newsAggregator.js:322-380`). The configured threshold in `server/config/newsConfig.js` is not read by the aggregator.
- The aggregator filters for a title longer than 10 characters and a description or summary, sorts by publication date, and slices to `maxArticles` (`server/utils/newsAggregator.js:466-488`).
- Each provider fetch catches errors, logs a message, and returns an empty list; outer `Promise.allSettled` also logs rejected requests (`server/utils/newsAggregator.js:150-319, 444-463`). The overall endpoint can therefore return success with incomplete or empty source results rather than a source-specific failure.
- No exponential backoff or persistent failure queue exists for news fetching.

## 4. PROCESSING

**Clustering and classification**

- Article clustering/grouping by event: **none**. Title-similarity removal is not a story-clustering step (`server/utils/newsAggregator.js:322-380`).
- Category and region values are selected or supplied by the editor; there is no automatic classifier. No language detection or translation service is present (`client/src/components/ArticleGeneration.jsx:14-58`, `server/controllers/articleController.js:590-676`).
- News API requests use English in several providers; editorial generation offers English, Arabic, and French choices, but no RTL UI behavior or input-language detection is implemented (`server/utils/newsAggregator.js:153-309`, `client/src/components/ArticleGeneration.jsx:50-58`).

**AI generation and prompt**

- Provider/model: Google Generative AI SDK, model `gemini-2.0-flash-exp`, temperature 0.7, max output 2048 tokens (`server/utils/gemini.js:1, 120-139`).
- It runs when an authenticated editor submits generation or regeneration, not automatically for each fetched item or each story (`server/routes/articleRoutes.js:42, 55`, `server/controllers/articleController.js:590-799, 820-959`).
- The request prompt asks for an 800–1200 word article from headline and summary. The generated Article is saved as `draft`; a summary field is derived from the first two eligible sentences of the generated text (`server/controllers/articleController.js:676-799, 962-1040`).
- Prompt text (template, as written in code):

```text
Generate a comprehensive, well-structured article based on this news headline and information:

HEADLINE: "${title}"
SUMMARY: "${summary || 'No additional summary provided'}"
CATEGORY: ${category}
TONE: ${tone}
LANGUAGE: ${language}
SOURCE: ${sourceName || 'News Source'}
PUBLISHED: ${publishedAt ? new Date(publishedAt).toLocaleDateString() : 'Recent'}

Please generate a complete article with the following structure:

1. Start with an engaging introduction that draws the reader in

2. Follow with a detailed main body (800-1200 words) that:
   - Provides context and background
   - Analyzes key points
   - Includes relevant examples or data
   - Uses clear paragraph breaks for readability

3. End with a strong conclusion summarizing key points

IMPORTANT GUIDELINES:
- Write in ${tone} tone
- Use clear, engaging language
- Ensure factual accuracy
- Include relevant context
- Break into readable paragraphs
- Add depth beyond the headline

FORMAT REQUIREMENTS:
- Provide the article in plain text format only
- Use clear paragraph breaks (double line breaks between paragraphs)
- Do NOT include markdown formatting (no **bold** or *italic*)
- Do NOT include metadata like "Published:", "Source:", or "Category:"
- Start directly with the article content
```

- Cache: none. Deduplication/cache is not applied to AI generation; generating the same story again creates/regenerates Article content.
- Language handling: the chosen language is interpolated into the prompt, but there is no output-language verification. Translation and language detection: none.
- Controls: route limit is 10 generation requests per 5 minutes per IP; Gemini helper has a five-request concurrency/token mechanism and up to three retries. A `GENERATION_TIMEOUT` constant is declared but not applied to the model request (`server/middleware/rateLimiter.js:31-48`, `server/utils/gemini.js:15-17, 88-117, 152-177`).
- Grounding/hallucination safeguards: the prompt requests factual accuracy, but the code does not verify claims, require citations, compare output against source text, or run a grounding check. Source URL is stored as metadata, not provided as evidence in the prompt (`server/controllers/articleController.js:676-799, 962-1003`).
- Cost limits: no spend/budget tracking or per-account quota is present. A single news-fetch UI action requests several aggregation endpoints, each of which can call multiple providers; LLM length is specified as long-form (`client/src/components/ArticleGeneration.jsx:179-205`, `server/utils/newsAggregator.js:393-444`).

## 5. PUBLISHING AND FRONTEND

**Pages, API, and delivery**

- React routes: `/`, `/main`, and `/website` display the public MainView; `/login`; `/dashboard` and `/admin` are client-side protected; other paths navigate to `/` (`client/src/App.js:65-97`).
- The Express API serves `/health`, `/api/news/*`, `/api/articles/*`, `/api/analytics/*`, and `/api/auth/*`. In production it serves `client/build` if present (`server/index.js:58-77, 88-135`).
- Article details use an in-page popup; the app does not declare a distinct `/article/:id` route (`client/src/App.js`, `client/src/pages/MainView.jsx`, `client/src/components/ArticlePopup.jsx`).
- Render deployment is configured as one Node web service (`render.yaml`). `README.md` mentions an `onrender.com` HTTPS URL, but live deployment, custom domain, and active HTTPS status are **UNKNOWN**. Local HTTPS startup is conditional on certificate files under `server/ssl` (`server/index.js:139-158`).
- Footer links to `/about`, `/contact`, `/feed`, `/blog`, `/privacy`, and `/terms`, but none are declared as app routes; the application has a catch-all navigation to `/` (`client/src/components/Footer.jsx:26-68`, `client/src/App.js:95-97`). In particular, `/feed` is only a displayed link, not an RSS output implementation.

**Outbound channels and source links**

- Telegram, newsletter, email delivery, RSS generation, and automated social posting code: **none found**. The article popup has user-initiated share links for external social sites; that is not automatic publishing (`client/src/components/ArticlePopup.jsx:177-207`).
- Public articles do **not** link to original sources on every item. The public card and article popup do not render `sourceUrl`; their visible source link is absent (`client/src/components/MainArticleCard.jsx`, `client/src/components/ArticlePopup.jsx`). The admin ArticleCard conditionally displays a source link when `sourceUrl` is present (`client/src/components/ArticleCard.jsx:295-312`), and the generation UI exposes provider links (`client/src/components/ArticleGeneration.jsx:878-890`).
- Source URL/name are accepted and persisted when generating an article, but there is no requirement that they be present (`server/models/Article.js:79-85`, `server/controllers/articleController.js:590-799`).

**UI languages**

- The document declares English and UI labels are English (`client/public/index.html:2`, `client/src/`).
- Article generation provides English, Arabic, and French output choices (`client/src/components/ArticleGeneration.jsx:50-58`).
- UI translations, Arabic RTL layout, `dir="rtl"`, or i18n framework were not found. Arabic/French support is limited to a generation setting, not a localized UI.

## 6. AWS AND INFRASTRUCTURE

**AWS services**

- No application AWS service configuration, SDK calls, IaC, or AWS deployment workflow was found: no configured Lambda, EventBridge, S3, DynamoDB, RDS, API Gateway, Amplify, EC2, CloudFront, SES, or Secrets Manager integration.
- `server/package-lock.json` contains a transitive `@aws-sdk/credential-providers` dependency reference. No direct AWS integration is shown in application source (`server/package-lock.json:1032-1041`).

**Deployment and environments**

- `render.yaml` defines one Render `web` service named `neopress`, Node environment, Oregon region, free plan, build steps that build the client and install server dependencies, and `npm start` as startup command (`render.yaml:1-18`).
- Render config sets `NODE_ENV=production` and `PORT=10000`; there are no separate dev/staging/prod service declarations or CI/CD workflows in the inspected tree (`render.yaml`).
- Root `npm start` executes `node server/index.js`; production static files are hosted by that server (`package.json`, `server/index.js:88-135`).
- Server has optional local certificate-file HTTPS on `HTTPS_PORT` (default 5443); the Render configuration does not provide certificate setup. Platform TLS behavior and live TLS status: **UNKNOWN** (`server/index.js:139-158`, `render.yaml`).
- Deployment currently configured: Render. Actual deployment state and environment variable provisioning: **UNKNOWN**.

**Cost / reliability considerations**

- No AWS spend is implied by the application configuration. Render specifies a free web plan, but actual usage and billing are **UNKNOWN** (`render.yaml`).
- News endpoints can trigger requests to up to five paid/quota-limited external providers per aggregation; requests are user/API-driven and not scheduled. Provider limits listed in code are not enforced locally (`server/utils/newsAggregator.js:4-38, 393-444`).
- LLM calls can generate long-form content and retry up to three times. No budget cap, per-user allowance, or usage accounting exists (`server/controllers/articleController.js:962-1003`, `server/utils/gemini.js:88-117`).
- General API rate limiting is process-local Express middleware (default 100 requests/15 minutes); generation has a separate process-local limit. Multi-instance shared limiting is not configured (`server/middleware/rateLimiter.js:4-48`).

## 7. MONITORING AND ANALYTICS

- Winston writes JSON logs to `server/logs/error.log` and `server/logs/combined.log`; non-production also gets console logs (`server/middleware/errorHandler.js:3-23`). Existing log contents were not inspected.
- `/health` reports API status, timestamp, uptime, and environment; it does not test the database or external providers (`server/index.js:58-67`).
- `/api/news/health` reports whether provider key variables are set, not whether provider APIs are reachable (`server/routes/news.js:13-34`).
- Database health is implemented as a CLI script/helper (`server/package.json`, `server/utils/database.js:68-86`); no separate database health endpoint or alerting integration was found.
- No PagerDuty, email alerts, external error tracking, centralized log service, or uptime monitor configuration was found.
- Internal analytics count Article views/likes/shares and aggregate content metrics. No visit analytics, unique visitors, returning readers, session tracking, or external analytics integration was found (`server/controllers/analyticsController.js`, `server/models/Article.js:88-104`).
- Counters are mutable API fields rather than verified reader events; analytics routes are not protected by auth (`server/routes/analyticsRoutes.js`).

## 8. CONFIG AND SECRETS HANDLING

**Environment variable names and usage**
Names only; no values are reproduced.

| Variable | Where used |
|---|---|
| `NODE_ENV` | Required/diagnostic startup behavior, static hosting, error logging, development JWT fallback (`server/index.js`, `server/controllers/adminController.js`, `server/middleware/errorHandler.js`) |
| `PORT`, `HTTPS_PORT` | HTTP and optional HTTPS listeners (`server/index.js`) |
| `MONGODB_URI`, `MONGO_URI` | Mongo connection (`server/index.js`, `server/setup-mongo.js`, `server/seed-admin.js`, `server/add-admin.js`, `server/check-admins.js`) |
| `JWT_SECRET` | JWT signing and verification (`server/controllers/adminController.js`, `server/middleware/authMiddleware.js`) |
| `GEMINI_API_KEY` | Google Generative AI client (`server/utils/gemini.js`) |
| `NEWSAPI_API_KEY`, `GNEWS_API_KEY`, `NEWSDATA_API_KEY`, `GUARDIAN_API_KEY`, `CURRENTS_API_KEY` | External news providers and news health response (`server/utils/newsAggregator.js`, `server/routes/news.js`) |
| `CORS_ORIGIN` | Comma-separated CORS allowlist (`server/middleware/security.js`) |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS` | General Express rate limiter (`server/middleware/rateLimiter.js`) |
| `LOG_LEVEL` | Winston level (`server/middleware/errorHandler.js`) |
| `DEFAULT_ADMIN_NAME`, `DEFAULT_ADMIN_EMAIL`, `DEFAULT_ADMIN_PASSWORD` | Admin seeding script (`server/seed-admin.js`) |
| `REACT_APP_API_URL` | Frontend API base URL (`client/src/services/api.js`); variable name also appears in `client/.env.production` |

`render.yaml` defines `NODE_ENV` and `PORT`; it does not define the other runtime secrets. Whether those variables are provisioned in the live platform is **UNKNOWN**.

**Hardcoded/committed handling**

- The README contains sample admin login credentials; the seed-admin npm scripts also embed credential arguments. Values are intentionally omitted. Whether these credentials work against any live system is **UNKNOWN** (`README.md`, `server/package.json`).
- A static development JWT fallback exists in the admin login controller. It is not used when `NODE_ENV` is exactly production, but it is an unsafe default for other environments (`server/controllers/adminController.js:67`).
- Mongo setup and seeding scripts log the configured connection URI (`server/setup-mongo.js`, `server/seed-admin.js`). Such logging can expose credentials if the URI contains them; no URI value is reproduced here.
- `server/.gitignore` excludes `.env`, `.env.production`, logs, certificates, and dependencies. `client/.gitignore` excludes local env variants and `.env.production.local`, but does not exclude the existing `client/.env.production` file. Whether that file is tracked/committed is **UNKNOWN** (not checked through Git metadata).
- There is no root `.gitignore` in the workspace listing; nested client/server ignore files exist. The production client env file contains the `REACT_APP_API_URL` variable name; its value is not disclosed here (`client/.env.production`, `client/.gitignore`).

## 9. CODE QUALITY AND RISKS

**Tests and maintenance**

- No test/spec files were found under `client/src`; the client manifest provides a Create React App test command but there is no visible project test suite. Coverage: none evidenced (`client/package.json`).
- No TODO/FIXME/XXX/HACK markers were found in application source during the inspection.
- `server/config/newsConfig.js` duplicates provider/dedup/filter/performance settings but is not imported by the aggregator; the aggregator hardcodes its provider list and threshold (`server/config/newsConfig.js`, `server/utils/newsAggregator.js`).
- `GENERATION_TIMEOUT` is declared but unused (`server/utils/gemini.js:15-17`).
- The frontend API service exposes a category analytics request, but the backend analytics router has no category analytics route (`client/src/services/api.js`, `server/routes/analyticsRoutes.js`).
- Footer informational/legal/feed paths are presentational links with no corresponding React routes (`client/src/components/Footer.jsx`, `client/src/App.js`).
- `client/src/components/ArticlesView.jsx` writes Article fields into a new window with `document.write` without HTML escaping. Stored Article content/title/source fields can therefore create an HTML/script injection risk when that view is opened (`client/src/components/ArticlesView.jsx:401-430`).

**Security and operational risks**

- **Unauthenticated admin registration:** `POST /api/auth/register` calls `registerAdmin` without auth middleware or validation. Registration creates an Admin account whose role defaults to `admin`; the client-side protected dashboard is not a security boundary (`server/routes/adminRoutes.js:8-10`, `server/controllers/adminController.js:14-25`, `server/models/Admin.js:7-8`).
- **Unpublished content exposure:** public `GET /api/articles` defaults `status` to `all`, and `GET /api/articles/:id` does not enforce published status. Draft/pending/rejected content can be read without authentication (`server/routes/articleRoutes.js:33,45`, `server/controllers/articleController.js:7-59,88-126`).
- `PATCH /api/articles/:id/views` and `/engagement` are unauthenticated; callers can mutate view/engagement counters (`server/routes/articleRoutes.js:53-54`, `server/controllers/articleController.js:526-588`).
- News-fetch routes and analytics routes are public. News query endpoints call third-party providers, so public requests can consume provider quotas (`server/routes/news.js:38-49`, `server/routes/analyticsRoutes.js`, `server/utils/newsAggregator.js`).
- The public aggregator does no scraping; it consumes provider APIs. No `robots.txt` was found in the inspected public tree. Terms/rights/attribution requirements for returned news content are **UNKNOWN**; only admin/generation views visibly expose source links, not public article cards (`client/src/components/ArticleCard.jsx`, `client/src/components/MainArticleCard.jsx`, `client/src/components/ArticlePopup.jsx`).
- External source links are not consistently validated or shown on public items (`server/models/Article.js:79-85`, `client/src/components/MainArticleCard.jsx`, `client/src/components/ArticlePopup.jsx`). The admin printed-view source link lacks `rel="noopener"` while opened in a new tab (`client/src/components/ArticlesView.jsx:426-427`).
- Auth uses JWT and bcrypt; Helmet, CORS allowlisting, request body size limits, and rate limits exist, but these do not mitigate the public registration and data/counter mutation issues (`server/middleware/security.js`, `server/middleware/rateLimiter.js`, `server/index.js:48-55`).
- `createIndexes()` drops all current Article indexes at startup, then creates a subset of indexes. This is a potentially disruptive startup operation and can remove indexes not recreated by the helper (`server/utils/database.js:8-58`).
- The server checks `MONGODB_URI` as required before startup even though its connection helper also supports `MONGO_URI`; deployment configured with only the alias will exit before reaching that fallback (`server/index.js:32-35, 160-165`).
- No CI workflow, scheduled worker, automated retry queue, or persistent ingestion checkpoint was found. These absences make unattended ingestion unavailable, rather than merely fragile.

## 10. REUSE VERDICT

| Component | Exists? (Yes/Partial/No) | Quality (Good/OK/Poor) | Verdict (Keep / Refactor / Rewrite / Missing) | Notes |
|---|---|---|---|---|
| Data model | Partial | Poor | Refactor | Useful Article/Admin schemas, but no Source, raw-ingest, Story, or story Summary model. |
| RSS fetching | No | Poor | Missing | Current providers are REST APIs; no RSS parser or feed URL catalog. |
| Scheduler | No | Poor | Missing | Fetch occurs on API/UI requests; no scheduled worker. |
| Deduplication | Partial | Poor | Refactor | In-memory fuzzy title match only; no URL key or durable uniqueness. |
| Clustering | No | Poor | Missing | No story/event grouping. |
| Summarization | Partial | Poor | Refactor | Manual Gemini long-form generation from headline/summary; no grounded/cached per-story summary. |
| Source-link handling | Partial | Poor | Refactor | Stored with generated drafts and shown in admin/generation UI, not on all public items. |
| Frontend | Yes | OK | Keep | React public view/dashboard/editor exist; public delivery depends on existing API and has route gaps. |
| Telegram/newsletter | No | Poor | Missing | No delivery integration; only manual share buttons and an unimplemented RSS footer link. |
| Logging/alerts | Partial | OK | Refactor | Winston files and basic health endpoints; no alerting or external error monitoring. |
| Analytics | Partial | Poor | Refactor | Stored counters/content aggregates, not reader/returning-user analytics. |
| Deployment/IaC | Partial | OK | Refactor | Single Render service config; no AWS IaC, CI/CD, or separate environments. |
| Tests | No | Poor | Missing | Test script exists but no project test files found. |

## 11. TOP 10 GAPS vs TARGET

1. **Unauthenticated registration can create administrator accounts** — `server/routes/adminRoutes.js`, `server/controllers/adminController.js`.
2. **Public article reads expose non-published records** — `server/routes/articleRoutes.js`, `server/controllers/articleController.js`.
3. **No scheduled RSS ingestion or persistent raw-item pipeline**; live fetching happens only on demand — `server/routes/news.js`, `server/utils/newsAggregator.js`, `server/config/newsConfig.js`.
4. **No URL deduplication or event clustering**; only temporary title similarity filtering — `server/utils/newsAggregator.js`.
5. **No reliable story-grounded summary pipeline**; long-form LLM output is not cited, checked, or cached — `server/controllers/articleController.js`, `server/utils/gemini.js`.
6. **Stored content is inserted unescaped into `document.write`** in the editor print view — `client/src/components/ArticlesView.jsx`.
7. **Public cards do not show original-source links on every item**, weakening attribution and traceability — `client/src/components/MainArticleCard.jsx`, `client/src/components/ArticlePopup.jsx`.
8. **Target Source/Story/Summary records are absent**; only editorial Article and Admin models exist — `server/models/Article.js`, `server/models/Admin.js`.
9. **No publish pipeline to Telegram/newsletter/RSS**; footer RSS and legal links are placeholders with no route implementation — `client/src/components/Footer.jsx`, `client/src/App.js`.
10. **No unattended operations feedback or test safety net**: no CI, automated tests, alerting, or ingestion failure queue — `client/package.json`, `server/middleware/errorHandler.js`, `render.yaml`.

## 12. QUESTIONS FOR THE OWNER

- Is the Render service named in `render.yaml` currently deployed, and what are its live URL, custom domain, TLS state, and runtime version?
- Which MongoDB deployment/region is used in production, and what are its backup, retention, and access-control settings?
- Are the sample credentials in `README.md` or seed scripts active anywhere? If so, have they been disabled/rotated?
- Which provider API keys are actually provisioned, and what provider quota/licensing/attribution requirements apply to the intended use?
- Should frontend language support mean translated UI and RTL, or only translated generated content?
- Is the desired product to publish provider articles directly, AI-written drafts after editorial review, or both?
- What audience/usage analytics are required, and what consent/privacy policy should govern them?
- What are the acceptable AI usage budget, refresh frequency, source retention policy, and outage behavior?
- Should `/feed`, About, Contact, Privacy, and Terms be implemented as real outputs/pages?

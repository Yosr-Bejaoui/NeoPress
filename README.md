# NeoPress - AI-Powered News Platform

A modern, full-stack news platform that leverages AI to generate and manage news articles with real-time analytics and content management capabilities.

## Features

- **AI-Powered Article Generation** using Google Gemini
- **Real-time News Integration** with NewsAPI
- **Advanced Analytics Dashboard** with engagement metrics
- **Content Management System** for editors and admins
- **Responsive Design** with modern UI/UX
- **Secure Authentication** with JWT tokens
- **Rate Limiting** and security middleware
- **Database Optimization** with proper indexing


## Test the Dashboard

Admin access must be provisioned privately through the server environment; do not use committed sample credentials.

Access the dashboard at: https://neopress-n4qq.onrender.com/login

## Tech Stack

### Frontend
- React 19.1.1
- Tailwind CSS
- Lucide React Icons
- Axios for API calls

### Backend
- Node.js with Express
- MongoDB with Mongoose
- JWT Authentication
- Google Gemini AI
- Winston Logging
- Express Rate Limiting
- Helmet Security


## API Endpoints

### Authentication
- `POST /api/auth/login` - Admin login
- `GET /api/auth/me` - Get current user

### Articles
- `GET /api/articles` - Get all articles
- `GET /api/articles/:id` - Get article by ID
- `POST /api/articles` - Create article (Auth required)
- `PUT /api/articles/:id` - Update article (Auth required)
- `DELETE /api/articles/:id` - Delete article (Auth required)
- `POST /api/articles/generate` - Generate AI article (Auth required)

### Analytics
- `GET /api/analytics/dashboard` - Dashboard statistics
- `GET /api/analytics/trending` - Trending articles
- `GET /api/analytics/articles/:id` - Article analytics

### Health
- `GET /health` - Health check endpoint

## Development

### Available Scripts

#### Server
```bash
npm start          # Start production server
npm run dev        # Start development server with nodemon
npm run setup:db   # Setup MongoDB connection
npm run seed:admin    # Seed administrator from DEFAULT_ADMIN_* environment variables
npm run logs       # View application logs
```

#### Client
```bash
npm start          # Start development server
npm run build      # Build for production
npm test           # Run tests
```

## Security Features

- **JWT Authentication** with secure token handling
- **Rate Limiting** to prevent abuse
- **CORS Protection** with configurable origins
- **Input Validation** with express-validator
- **Security Headers** with Helmet
- **Error Handling** with proper logging
- **SQL Injection Protection** with Mongoose

## How the pipeline works

The automated news pipeline collects public RSS headlines, groups related reports into stories, optionally generates strictly grounded summaries, and builds a static Arabic/French public site (`site/dist`).

```mermaid
flowchart LR
  Fetch["Fetch RSS feeds"] --> Embed["Embed items"]
  Embed --> Cluster["Cluster into stories"]
  Cluster --> Summarize["Summarize & verify"]
  Summarize --> Build["Build static site (site/dist)"]
  Build --> Deploy["Deploy (GitHub Pages)"]
```

- **Fetch**: `.github/workflows/fetch-feeds.yml` runs `npm run fetch:feeds` to ingest new RSS items from active sources into MongoDB.
- **Embed & Cluster**: `.github/workflows/embed-cluster.yml` runs `npm run embed:items` and `npm run cluster:stories -- --write` to group similar reports into multi-source `Story` records.
- **Summarize**: `npm run summarize:stories` generates neutral Arabic/French summaries and verifies every claim against the source titles and snippets with deterministic checks and a verifier model.
- **Build site**: `npm run build:site` generates static RTL Arabic and LTR French pages, section feeds, RSS, sitemap, and a minimal headline search index into `site/dist`.
- **Deploy**: `.github/workflows/deploy-site.yml` is prepared (currently disabled) to publish `site/dist` to GitHub Pages once Pages is enabled in repository settings.

## Content rules

- **Summaries-only / link-out policy**: Public pages never republish full article bodies or RSS snippets (`snippet`). Every story links directly to the original source articles (`rel="noopener noreferrer"`).
- **Source-terms gating (`summaryAllowed`)**: Each source defaults to `summaryAllowed: false`. Until a source's terms are reviewed and explicitly allowed, stories containing items from that source remain headline-only.
- **Headline-only safety rules**:
  - Tunisian `politics` and `justice_security` stories are always headline-only.
  - `health` stories require trusted sources (`healthTrusted: true`).
  - Stories with cluster cohesion below `0.88` remain headline-only.
  - Only verified summaries (`status: "ok"` and `verified: true`) passing all grounding checks (numbers, proper nouns/years, length, script, URLs, verifier) are rendered; everything else displays headline + "Read at the sources".

## Performance Optimizations

- **Database Indexing** for faster queries
- **Connection Pooling** for MongoDB
- **Gzip Compression** for responses
- **Static Asset Caching**
- **Request Size Limits**
- **Graceful Shutdown** handling


## 📄 License

This project is licensed under the ISC License.





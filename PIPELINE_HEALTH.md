# Pipeline health report

Generated: 2026-12-17T20:40:20.138Z
Database connection: MONGODB_URI loaded from server/.env (value not displayed).

## FeedItem counts

- Total FeedItems: 923
- Items with storyId null or missing: 923

### Per source

| Source | Language | Count | Newest publishedAt |
| --- | --- | ---: | --- |
| African Manager - Hi Tech | fr | 10 | 2026-12-16T16:05:30.000Z |
| Assabah News | ar | 96 | 2026-12-17T19:42:18.000Z |
| Business News | fr | 86 | 2026-12-17T19:51:49.000Z |
| Engadget | en | 142 | 2026-12-17T19:05:41.000Z |
| Kapitalis | fr | 71 | 2026-12-17T19:08:13.000Z |
| Mosaïque FM (Arabic) | ar | 304 | 2026-12-17T19:47:00.000Z |
| Mosaïque FM (French) | fr | 179 | 2026-12-17T19:38:00.000Z |
| The Verge - Tech | en | 0 | never |
| Voice of America (VOA) | en | 35 | 2026-12-17T19:05:00.000Z |
| Webdo - Tech | fr | 0 | never |

### Per language

| Language | Count |
| --- | ---: |
| ar | 400 |
| en | 177 |
| fr | 346 |

## Data quality

- Missing or invalid publishedAt: 0
- Empty title: 0
- Snippet containing HTML tags or entities: 0
- Snippet longer than 500 characters: 0
- Duplicate canonicalUrl values: 0 (0 affected items; expected 0)
- Duplicate (sourceId + title) pairs: 3 (6 affected items)
- FeedItem language different from Source.language: 0

## Scheduler reliability (last 5 days)

- FetchLog entries: 104
- Grouped runs (logs no more than 2 minutes apart): 13
- Median gap between runs: 540.8 minutes
- Maximum gap between runs: 1272.1 minutes

### Gaps longer than 90 minutes

- 2026-12-12T21:18:50.565Z to 2026-12-13T07:49:42.600Z (630.9 minutes)
- 2026-12-13T07:49:42.600Z to 2026-12-13T23:17:49.360Z (928.1 minutes)
- 2026-12-13T23:17:49.360Z to 2026-12-14T10:54:19.595Z (696.5 minutes)
- 2026-12-14T10:54:19.595Z to 2026-12-15T08:06:24.348Z (1272.1 minutes)
- 2026-12-15T08:06:24.348Z to 2026-12-16T03:50:08.485Z (1183.7 minutes)
- 2026-12-16T03:50:08.485Z to 2026-12-16T14:57:31.010Z (667.4 minutes)
- 2026-12-16T14:57:31.010Z to 2026-12-16T22:28:11.018Z (450.7 minutes)
- 2026-12-16T22:28:11.018Z to 2026-12-17T02:39:26.037Z (251.3 minutes)
- 2026-12-17T02:39:26.037Z to 2026-12-17T08:59:22.238Z (379.9 minutes)
- 2026-12-17T08:59:22.238Z to 2026-12-17T15:37:54.857Z (398.5 minutes)
- 2026-12-17T15:37:54.857Z to 2026-12-17T20:01:32.148Z (263.6 minutes)

### Failures per source

| Source | Failures | Last error (max 150 chars) |
| --- | ---: | --- |
| Assabah News | 1 | fetch failed |

## Source status

| Source | Last status | Consecutive failures | Last fetched | New FeedItems in last 48h |
| --- | --- | ---: | --- | ---: |
| African Manager - Hi Tech | ok | 0 | 2026-12-17T20:06:00.797Z | 3 |
| Assabah News | ok | 0 | 2026-12-17T20:05:53.639Z | 44 |
| Business News | ok | 0 | 2026-12-17T20:05:57.142Z | 46 |
| Engadget | ok | 0 | 2026-12-17T20:06:02.085Z | 51 |
| Kapitalis | ok | 0 | 2026-12-17T20:05:58.649Z | 37 |
| Mosaïque FM (Arabic) | ok | 0 | 2026-12-17T20:05:51.997Z | 159 |
| Mosaïque FM (French) | ok | 0 | 2026-12-17T20:05:54.378Z | 76 |
| The Verge - Tech | never | 0 | never | 0 (STALE) |
| Voice of America (VOA) | ok | 0 | 2026-12-17T20:06:01.593Z | 13 |
| Webdo - Tech | never | 0 | never | 0 (STALE) |

## Storage (approximate)

| Collection | Documents | Data size (bytes) | Storage size (bytes) |
| --- | ---: | ---: | ---: |
| summaries | 0 | 0 | 32768 |
| articles | 0 | 0 | 4096 |
| stories | 0 | 0 | 32768 |
| admins | 0 | 0 | 4096 |
| feeditems | 923 | 901141 | 434176 |
| fetchlogs | 120 | 16700 | 45056 |
| sources | 10 | 3068 | 36864 |

## Problems found (ranked)

1. **Scheduler gaps longer than 90 minutes** — 11
2. **FetchLog failures** — 1
3. **Duplicate (sourceId, title) pairs** — 3
4. **Sources with no FeedItem ingested in the last 48 hours** — 2

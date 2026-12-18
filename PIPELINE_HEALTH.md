# Pipeline health report

Generated: 2026-12-18T18:20:36.744Z
Database connection: MONGODB_URI loaded from server/.env (value not displayed).

## FeedItem counts

- Total FeedItems: 1074
- Items with storyId null or missing: 0

### Per source

| Source | Language | Count | Newest publishedAt |
| --- | --- | ---: | --- |
| African Manager - Hi Tech | fr | 10 | 2026-12-16T16:05:30.000Z |
| Assabah News | ar | 121 | 2026-12-18T17:36:00.000Z |
| Business News | fr | 107 | 2026-12-18T17:42:28.000Z |
| Engadget | en | 159 | 2026-12-18T17:45:00.000Z |
| Kapitalis | fr | 81 | 2026-12-18T09:34:04.000Z |
| Mosaïque FM (Arabic) | ar | 359 | 2026-12-18T17:23:00.000Z |
| Mosaïque FM (French) | fr | 199 | 2026-12-18T17:24:00.000Z |
| The Verge - Tech | en | 0 | never |
| Voice of America (VOA) | en | 38 | 2026-12-18T13:14:31.000Z |
| Webdo - Tech | fr | 0 | never |

### Per language

| Language | Count |
| --- | ---: |
| ar | 480 |
| en | 197 |
| fr | 397 |

## Data quality

- Missing or invalid publishedAt: 0
- Empty title: 0
- Snippet containing HTML tags or entities: 0
- Snippet longer than 500 characters: 0
- Duplicate canonicalUrl values: 0 (0 affected items; expected 0)
- Duplicate (sourceId + title) pairs: 3 (6 affected items)
- FeedItem language different from Source.language: 0

## Scheduler reliability (last 5 days)

- FetchLog entries: 120
- Grouped runs (logs no more than 2 minutes apart): 15
- Median gap between runs: 389.2 minutes
- Maximum gap between runs: 1272.1 minutes

### Gaps longer than 90 minutes

- 2026-12-13T23:17:49.360Z to 2026-12-14T10:54:19.595Z (696.5 minutes)
- 2026-12-14T10:54:19.595Z to 2026-12-15T08:06:24.348Z (1272.1 minutes)
- 2026-12-15T08:06:24.348Z to 2026-12-16T03:50:08.485Z (1183.7 minutes)
- 2026-12-16T03:50:08.485Z to 2026-12-16T14:57:31.010Z (667.4 minutes)
- 2026-12-16T14:57:31.010Z to 2026-12-16T22:28:11.018Z (450.7 minutes)
- 2026-12-16T22:28:11.018Z to 2026-12-17T02:39:26.037Z (251.3 minutes)
- 2026-12-17T02:39:26.037Z to 2026-12-17T08:59:22.238Z (379.9 minutes)
- 2026-12-17T08:59:22.238Z to 2026-12-17T15:37:54.857Z (398.5 minutes)
- 2026-12-17T15:37:54.857Z to 2026-12-17T20:01:32.148Z (263.6 minutes)
- 2026-12-17T20:05:51.329Z to 2026-12-18T00:26:00.345Z (260.2 minutes)
- 2026-12-18T00:26:00.345Z to 2026-12-18T05:50:47.520Z (324.8 minutes)
- 2026-12-18T05:50:47.520Z to 2026-12-18T12:31:18.452Z (400.5 minutes)
- 2026-12-18T12:31:18.452Z to 2026-12-18T17:51:19.737Z (320.0 minutes)

### Failures per source

| Source | Failures | Last error (max 150 chars) |
| --- | ---: | --- |
| Assabah News | 1 | fetch failed |

## Source status

| Source | Last status | Consecutive failures | Last fetched | New FeedItems in last 48h |
| --- | --- | ---: | --- | ---: |
| African Manager - Hi Tech | ok | 0 | 2026-12-18T17:51:31.227Z | 1 |
| Assabah News | ok | 0 | 2026-12-18T17:51:22.155Z | 49 |
| Business News | ok | 0 | 2026-12-18T17:51:26.873Z | 47 |
| Engadget | ok | 0 | 2026-12-18T17:51:32.630Z | 44 |
| Kapitalis | ok | 0 | 2026-12-18T17:51:29.883Z | 27 |
| Mosaïque FM (Arabic) | ok | 0 | 2026-12-18T17:51:20.609Z | 134 |
| Mosaïque FM (French) | ok | 0 | 2026-12-18T17:51:22.616Z | 57 |
| The Verge - Tech | never | 0 | never | 0 (STALE) |
| Voice of America (VOA) | ok | 0 | 2026-12-18T17:51:32.051Z | 12 |
| Webdo - Tech | never | 0 | never | 0 (STALE) |

## Storage (approximate)

| Collection | Documents | Data size (bytes) | Storage size (bytes) |
| --- | ---: | ---: | ---: |
| summaries | 0 | 0 | 32768 |
| articles | 0 | 0 | 4096 |
| stories | 765 | 227221 | 192512 |
| admins | 0 | 0 | 4096 |
| feeditems | 1074 | 11761317 | 15691776 |
| fetchlogs | 152 | 21148 | 45056 |
| sources | 10 | 3068 | 36864 |

## Problems found (ranked)

1. **Scheduler gaps longer than 90 minutes** — 13
2. **FetchLog failures** — 1
3. **Duplicate (sourceId, title) pairs** — 3
4. **Sources with no FeedItem ingested in the last 48 hours** — 2

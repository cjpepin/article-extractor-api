# Article Extractor API

An Express-based API that fetches a webpage, extracts article metadata and body text, optionally converts the body to Markdown, and can generate a 2-sentence summary with OpenAI.

## Stack

- Node.js + Express
- `axios` for fetching URLs
- `cheerio` for HTML parsing and metadata extraction
- `@mozilla/readability` + `jsdom` for main-content extraction
- `node-html-parser` as the fallback parser
- OpenAI `gpt-4o-mini` for summaries
- `node-cache` for 6-hour response caching
- `express-rate-limit` for per-key throttling
- `zod` for request and response validation
- `winston` for structured JSON logging
- `dotenv` for configuration
- `turndown` for Markdown conversion when Readability succeeds

## Setup

```bash
npm install
cp .env.example .env
npm start
```

## Environment Variables

```env
OPENAI_API_KEY=
VALID_API_KEYS=key1,key2,key3
RAPIDAPI_PROXY_SECRET=
PORT=3000
HOST=0.0.0.0
TRUST_PROXY=true
CACHE_TTL_SECONDS=21600
REQUEST_TIMEOUT_MS=10000
USER_AGENT=Mozilla/5.0 (compatible; ArticleExtractorBot/1.0; +https://yourdomain.com/bot)
```

Notes:

- Use `VALID_API_KEYS` for direct/private access.
- Use `RAPIDAPI_PROXY_SECRET` to accept requests proxied through RapidAPI (via `X-RapidAPI-Proxy-Secret`).
- If both are set, either auth method is accepted.
- `TRUST_PROXY=true` is recommended on Railway so request IPs are resolved correctly behind the edge proxy.

## Endpoint

`POST /api/v1/extract`

Headers:

- `Content-Type: application/json`
- One of:
  - `X-API-Key: <your-api-key>`
  - `X-RapidAPI-Proxy-Secret: <your-rapidapi-proxy-secret>`

Request body:

```json
{
  "url": "https://en.wikipedia.org/wiki/Web_scraping",
  "include_summary": true,
  "include_markdown": false
}
```

## curl Examples

Basic extraction:

```bash
curl -X POST http://localhost:3000/api/v1/extract \
  -H "Content-Type: application/json" \
  -H "X-API-Key: key1" \
  -d '{
    "url": "https://en.wikipedia.org/wiki/Web_scraping"
  }'
```

Skip summary and include Markdown:

```bash
curl -X POST http://localhost:3000/api/v1/extract \
  -H "Content-Type: application/json" \
  -H "X-API-Key: key1" \
  -d '{
    "url": "https://en.wikipedia.org/wiki/Web_scraping",
    "include_summary": false,
    "include_markdown": true
  }'
```

## Response Shape

Successful response:

```json
{
  "success": true,
  "data": {
    "url": "https://en.wikipedia.org/wiki/Web_scraping",
    "canonical_url": "https://en.wikipedia.org/wiki/Web_scraping",
    "title": "Web scraping",
    "author": null,
    "published_date": null,
    "modified_date": null,
    "description": "Web scraping is data scraping used for extracting data from websites.",
    "image_url": "https://upload.wikimedia.org/...",
    "domain": "en.wikipedia.org",
    "language": "en",
    "body_text": "Clean article text...",
    "body_markdown": null,
    "summary": "Sentence one. Sentence two.",
    "word_count": 1234,
    "reading_time_minutes": 7,
    "tags": ["AI", "GPT-4o mini"],
    "is_paywalled": false
  },
  "meta": {
    "extract_time_ms": 412,
    "cached": false,
    "extractor_used": "readability"
  }
}
```

## Field Documentation

- `success`: Always `true` for successful extractions.
- `data.url`: The original URL sent by the client.
- `data.canonical_url`: Canonical URL from the page when present, otherwise the final redirected URL.
- `data.title`: Best available title using `og:title`, `twitter:title`, `<title>`, then the first `<h1>`.
- `data.author`: Best available author using metadata, JSON-LD, then common byline selectors.
- `data.published_date`: Published timestamp normalized to ISO 8601 when parseable.
- `data.modified_date`: Last modified timestamp normalized to ISO 8601 when parseable.
- `data.description`: `og:description`, Twitter description, or standard meta description.
- `data.image_url`: `og:image`, Twitter image, or the first sufficiently large article image.
- `data.domain`: Hostname derived from the canonical or final URL.
- `data.language`: Best-effort ISO 639-1 language code such as `en`.
- `data.body_text`: Cleaned article text with UI fragments, duplicate lines, and noisy whitespace removed.
- `data.body_markdown`: Markdown rendering of the extracted body when `include_markdown` is `true`; otherwise `null`.
- `data.summary`: 2-sentence OpenAI summary when `include_summary` is `true`; `null` if skipped or if the OpenAI call fails.
- `data.word_count`: Word count for the cleaned body text.
- `data.reading_time_minutes`: `Math.ceil(word_count / 200)`.
- `data.tags`: Tags from `article:tag`, `keywords`, and JSON-LD keywords.
- `data.is_paywalled`: Best-effort paywall flag based on page metadata, classes, response headers, or suspiciously short extracted text.
- `meta.extract_time_ms`: End-to-end extraction time in milliseconds.
- `meta.cached`: `true` when served from cache.
- `meta.extractor_used`: Which extraction strategy produced the article body.

## Extractor Fallback Chain

Extraction happens in this order:

1. `readability`: Uses Firefox Reader View logic via `@mozilla/readability` and `jsdom`.
2. `cheerio`: Removes noisy layout elements and scores likely content containers by text-to-HTML ratio.
3. `fallback`: Strips the body to plain text with `node-html-parser`.

The first method that produces at least 200 characters of cleaned text is used. If none reach that threshold, the API still returns the best available fallback result as long as some readable text was extracted.

## Paywall Detection Caveats

- Paywall detection is best effort only.
- The API flags pages as paywalled when it sees paywall metadata, known gated CSS class names, `x-paywall: true`, JSON-LD `isAccessibleForFree: false`, or unusually short extracted text.
- Some pages may be falsely flagged if they use similar CSS names for non-paywalled components.
- Some paywalls render content server-side and may not be detected perfectly.
- Paywalled content is not supported by design; short or gated results are returned as-is for transparency and are not cached.

## Caching

- Successful non-paywalled responses are cached for 6 hours by canonical URL.
- Responses are not cached when `is_paywalled` is `true`.
- Responses are not cached when `body_text` is under 200 characters.
- Summary output is cached with the extracted article data.

## Rate Limits

- `30` requests per minute per API key
- `1000` requests per day per API key
- Rate limit responses return HTTP `429`, a JSON body with `retry_after`, and a `Retry-After` header

For RapidAPI requests, the limiter key is derived from RapidAPI identity headers when available (`X-RapidAPI-User` / `X-RapidAPI-Subscription`) to avoid globally throttling all RapidAPI traffic as one client.

## Security Notes

- Only `http` and `https` URLs are accepted.
- Requests to localhost, loopback, and common private network ranges are rejected to reduce SSRF risk.
- Redirects are limited to 5 hops and checked for blocked hostnames and private IP literals.

## Railway Deployment

1. Create a new Railway project from this repo.
2. Railway will run `npm install` and `npm start` automatically.
3. Set environment variables in Railway:
   - `OPENAI_API_KEY`
   - `VALID_API_KEYS` (for direct usage) or `RAPIDAPI_PROXY_SECRET` (for RapidAPI-only usage)
   - `TRUST_PROXY=true`
   - Optional overrides: `CACHE_TTL_SECONDS`, `REQUEST_TIMEOUT_MS`, `USER_AGENT`
4. Keep `HOST=0.0.0.0` and let Railway provide `PORT`.
5. Verify health checks:
   - `GET /` returns service metadata
   - `GET /health` returns `{ "success": true }`

## RapidAPI Publishing

1. Deploy to Railway first and copy your public base URL.
2. In RapidAPI provider dashboard, create an API and set backend/base URL to Railway.
3. In RapidAPI security settings, copy the generated proxy secret.
4. Set that value as `RAPIDAPI_PROXY_SECRET` in Railway.
5. Configure endpoint in RapidAPI to forward `POST /api/v1/extract`.
6. In RapidAPI test console, call the endpoint with `Content-Type: application/json` and request body:

```json
{
  "url": "https://en.wikipedia.org/wiki/Web_scraping",
  "include_summary": true,
  "include_markdown": false
}
```

RapidAPI injects `X-RapidAPI-Proxy-Secret` automatically when configured, so consumers do not need your private `VALID_API_KEYS`.

## Logging

Each request is logged through `winston` as structured JSON with:

- timestamp
- API key suffix (last 4 chars)
- extracted domain
- extractor used
- word count
- cache hit status
- extraction time

## Error Responses

```json
{ "success": false, "error": "INVALID_URL", "message": "url must be a valid http or https URL" }
```

```json
{ "success": false, "error": "FORBIDDEN_URL", "message": "Private or blocked URLs are not permitted" }
```

```json
{ "success": false, "error": "FETCH_TIMEOUT", "message": "Target URL did not respond within 10 seconds" }
```

```json
{ "success": false, "error": "UNSUPPORTED_CONTENT_TYPE", "message": "URL does not point to an HTML page" }
```

```json
{ "success": false, "error": "EXTRACTION_FAILED", "message": "Could not extract readable content from this URL" }
```

```json
{ "success": false, "error": "RATE_LIMITED", "message": "Too many requests for this API key in the last minute", "retry_after": 60 }
```

```json
{ "success": false, "error": "FETCH_FAILED", "message": "Target URL returned an error" }
```

```json
{ "success": false, "error": "INTERNAL_ERROR", "message": "..." }
```

Some sites, including pages protected by Cloudflare or similar anti-bot systems, may instead return:

```json
{ "success": false, "error": "FETCH_FAILED", "message": "Target URL blocked automated access", "status": 403 }
```

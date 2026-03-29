const express = require('express');
const { requestSchema, responseSchema } = require('../schemas/extractSchema');
const { AppError } = require('../services/errors');
const { fetchUrl } = require('../services/fetcher');
const { extractMetadata } = require('../services/metadata');
const { extractArticleContent } = require('../services/extractor');
const { detectPaywall } = require('../services/paywall');
const { countWords } = require('../services/cleaner');
const { convertToMarkdown } = require('../services/markdown');
const { generateSummary } = require('../services/summarizer');
const cache = require('../services/cache');
const logger = require('../services/logger');

const router = express.Router();

function getApiKeySuffix(apiKey) {
  if (!apiKey) {
    return null;
  }

  return apiKey.slice(-4);
}

router.post('/api/v1/extract', async (req, res, next) => {
  const startTime = Date.now();

  try {
    const parsedRequest = requestSchema.safeParse(req.body);
    if (!parsedRequest.success) {
      throw new AppError(400, 'INVALID_URL', 'url must be a valid http or https URL');
    }

    const { url, include_summary, include_markdown } = parsedRequest.data;
    const fetched = await fetchUrl(url);
    const { metadata, jsonLd } = extractMetadata(fetched.html, fetched.finalUrl);
    const canonicalUrl = metadata.canonical_url || fetched.finalUrl || url;

    const cachedPayload = cache.get(canonicalUrl) || cache.get(url);
    if (cachedPayload) {
      let summary = include_summary ? cachedPayload.summary : null;
      if (include_summary && !summary) {
        summary = await generateSummary(cachedPayload.data.body_text);
        if (summary) {
          cache.set(canonicalUrl, {
            ...cachedPayload,
            data: {
              ...cachedPayload.data,
              summary
            },
            summary
          });
        }
      }

      const responseBody = responseSchema.parse({
        success: true,
        data: {
          ...cachedPayload.data,
          url,
          body_markdown: include_markdown
            ? convertToMarkdown(cachedPayload.sourceHtml, cachedPayload.meta.extractor_used)
            : null,
          summary
        },
        meta: {
          ...cachedPayload.meta,
          cached: true,
          extract_time_ms: Date.now() - startTime
        }
      });

      logger.info('article_extracted', {
        api_key: getApiKeySuffix(req.apiKey),
        domain: cachedPayload.data.domain,
        extractor_used: cachedPayload.meta.extractor_used,
        word_count: cachedPayload.data.word_count,
        cached: true,
        extract_time_ms: responseBody.meta.extract_time_ms
      });

      return res.json(responseBody);
    }

    const extraction = extractArticleContent(fetched.html, canonicalUrl);
    if (!extraction?.bodyText) {
      throw new AppError(422, 'EXTRACTION_FAILED', 'Could not extract readable content from this URL');
    }

    const bodyText = extraction.bodyText;
    const isPaywalled = detectPaywall({
      html: fetched.html,
      headers: fetched.headers,
      jsonLd,
      bodyText
    });
    const summary = include_summary ? await generateSummary(bodyText) : null;
    const bodyMarkdown = include_markdown
      ? convertToMarkdown(extraction.sourceHtml, extraction.extractorUsed)
      : null;
    const domain = new URL(canonicalUrl).hostname;
    const wordCount = countWords(bodyText);
    const responseBody = {
      success: true,
      data: {
        url,
        canonical_url: canonicalUrl,
        title: metadata.title,
        author: metadata.author,
        published_date: metadata.published_date,
        modified_date: metadata.modified_date,
        description: metadata.description,
        image_url: metadata.image_url,
        domain,
        language: metadata.language,
        body_text: bodyText,
        body_markdown: bodyMarkdown,
        summary,
        word_count: wordCount,
        reading_time_minutes: Math.ceil(wordCount / 200),
        tags: metadata.tags,
        is_paywalled: isPaywalled
      },
      meta: {
        extract_time_ms: Date.now() - startTime,
        cached: false,
        extractor_used: extraction.extractorUsed
      }
    };

    const validatedResponse = responseSchema.parse(responseBody);

    if (!validatedResponse.data.is_paywalled && validatedResponse.data.body_text.length >= 200) {
      const cachePayload = {
        data: {
          ...validatedResponse.data,
          url: canonicalUrl,
          body_markdown: null,
          summary
        },
        meta: {
          extractor_used: validatedResponse.meta.extractor_used
        },
        sourceHtml: extraction.sourceHtml,
        summary
      };
      cache.set(canonicalUrl, cachePayload);
    }

    logger.info('article_extracted', {
      api_key: getApiKeySuffix(req.apiKey),
      domain,
      extractor_used: extraction.extractorUsed,
      word_count: wordCount,
      cached: false,
      extract_time_ms: validatedResponse.meta.extract_time_ms
    });

    return res.json(validatedResponse);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;

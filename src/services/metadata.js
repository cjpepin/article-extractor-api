const cheerio = require('cheerio');

function getMetaContent($, selectors) {
  for (const selector of selectors) {
    const value = $(selector).attr('content') || $(selector).attr('value');
    if (value && value.trim()) {
      return value.trim();
    }
  }

  return null;
}

function normalizeDate(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
}

function normalizeLanguage(value) {
  if (!value) {
    return null;
  }

  const primary = value.split(',')[0].trim();
  return primary.split(/[-_]/)[0].toLowerCase() || null;
}

function textOrNull(value) {
  if (!value) {
    return null;
  }

  const cleaned = String(value).replace(/^by\s+/i, '').trim();
  return cleaned || null;
}

function parseJsonLd(html) {
  const $ = cheerio.load(html);
  const items = [];

  $('script[type="application/ld+json"]').each((_, element) => {
    const raw = $(element).contents().text().trim();
    if (!raw) {
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      items.push(parsed);
    } catch (error) {
      const sanitized = raw.replace(/,\s*([}\]])/g, '$1');
      try {
        items.push(JSON.parse(sanitized));
      } catch (ignoredError) {
        return;
      }
    }
  });

  return items;
}

function flattenJsonLd(items) {
  return items.flatMap((item) => {
    if (Array.isArray(item)) {
      return item;
    }

    if (item && Array.isArray(item['@graph'])) {
      return item['@graph'];
    }

    return item ? [item] : [];
  });
}

function getJsonLdValue(items, getter) {
  for (const item of flattenJsonLd(items)) {
    const value = getter(item);
    if (value) {
      return value;
    }
  }

  return null;
}

function extractKeywordsFromJsonLd(items) {
  for (const item of flattenJsonLd(items)) {
    const keywords = item?.keywords;
    if (Array.isArray(keywords)) {
      return keywords.map((keyword) => String(keyword).trim()).filter(Boolean);
    }

    if (typeof keywords === 'string') {
      return keywords.split(',').map((keyword) => keyword.trim()).filter(Boolean);
    }
  }

  return [];
}

function resolveUrl(value, baseUrl) {
  if (!value) {
    return null;
  }

  try {
    return new URL(value, baseUrl).toString();
  } catch (error) {
    return null;
  }
}

function extractMetadata(html, finalUrl) {
  const $ = cheerio.load(html);
  const jsonLd = parseJsonLd(html);

  const title =
    getMetaContent($, [
      'meta[property="og:title"]',
      'meta[name="twitter:title"]'
    ]) ||
    textOrNull($('title').first().text()) ||
    textOrNull($('h1').first().text());

  const author =
    getMetaContent($, ['meta[property="article:author"]', 'meta[property="og:author"]']) ||
    getJsonLdValue(jsonLd, (item) => {
      const authorValue = item?.author;
      if (Array.isArray(authorValue)) {
        return authorValue.map((entry) => entry?.name || entry).find(Boolean);
      }

      if (authorValue && typeof authorValue === 'object') {
        return authorValue.name || null;
      }

      return authorValue || null;
    }) ||
    getMetaContent($, ['meta[name="author"]']) ||
    textOrNull(
      $('[class*="author"], [class*="byline"], [rel="author"]')
        .first()
        .text()
    );

  const publishedDate =
    normalizeDate(
      getMetaContent($, ['meta[property="article:published_time"]', 'meta[property="og:published_time"]'])
    ) ||
    normalizeDate(getJsonLdValue(jsonLd, (item) => item?.datePublished || null)) ||
    normalizeDate($('time[datetime]').first().attr('datetime')) ||
    normalizeDate(getMetaContent($, ['meta[name="date"]', 'meta[name="DC.date"]']));

  const modifiedDate =
    normalizeDate(getMetaContent($, ['meta[property="article:modified_time"]'])) ||
    normalizeDate(getJsonLdValue(jsonLd, (item) => item?.dateModified || null)) ||
    normalizeDate(getMetaContent($, ['meta[name="last-modified"]']));

  const description = getMetaContent($, [
    'meta[property="og:description"]',
    'meta[name="twitter:description"]',
    'meta[name="description"]'
  ]);

  const language =
    normalizeLanguage($('html').attr('lang')) ||
    normalizeLanguage(getMetaContent($, ['meta[property="og:locale"]'])) ||
    normalizeLanguage($('meta[http-equiv="content-language"]').attr('content'));

  const articleTags = $('meta[property="article:tag"]')
    .map((_, element) => $(element).attr('content'))
    .get()
    .map((value) => String(value).trim())
    .filter(Boolean);

  const keywordTags = getMetaContent($, ['meta[name="keywords"]'])
    ?.split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  const tags = Array.from(new Set([...articleTags, ...(keywordTags || []), ...extractKeywordsFromJsonLd(jsonLd)]));

  const canonicalUrl =
    resolveUrl($('link[rel="canonical"]').attr('href'), finalUrl) ||
    resolveUrl(getMetaContent($, ['meta[property="og:url"]']), finalUrl) ||
    finalUrl ||
    null;

  const imageUrl =
    resolveUrl(getMetaContent($, ['meta[property="og:image"]', 'meta[name="twitter:image"]']), finalUrl) || null;

  const firstLargeImage =
    imageUrl ||
    $('article img, main img, [role="main"] img')
      .toArray()
      .map((element) => ({
        src: resolveUrl($(element).attr('src'), finalUrl),
        width: Number.parseInt($(element).attr('width') || '0', 10)
      }))
      .find((image) => image.src && image.width > 300)?.src ||
    null;

  return {
    metadata: {
      title: textOrNull(title),
      author: textOrNull(author),
      published_date: publishedDate,
      modified_date: modifiedDate,
      description: textOrNull(description),
      image_url: firstLargeImage || null,
      language,
      tags,
      canonical_url: canonicalUrl || null
    },
    jsonLd,
    $
  };
}

module.exports = {
  extractMetadata,
  parseJsonLd
};

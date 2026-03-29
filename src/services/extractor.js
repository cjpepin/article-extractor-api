const cheerio = require('cheerio');
const { JSDOM } = require('jsdom');
const { Readability } = require('@mozilla/readability');
const { parse } = require('node-html-parser');
const { cleanText } = require('./cleaner');

const CONTENT_SELECTORS = [
  'article',
  '[role="main"]',
  'main',
  '.post-content',
  '.article-body',
  '.entry-content',
  '#content',
  '.content'
];

const NOISE_SELECTORS = [
  'script',
  'style',
  'nav',
  'header',
  'footer',
  'aside',
  '[class*="sidebar"]',
  '[class*="ad"]',
  '[class*="banner"]',
  '[class*="popup"]',
  '[class*="cookie"]',
  '[class*="newsletter"]',
  '[class*="related"]',
  '[class*="comment"]',
  '[id*="sidebar"]',
  '[id*="footer"]',
  '[id*="header"]',
  '[class*="social"]',
  '[class*="share"]',
  '[class*="promo"]'
];

function scoreNode($, element) {
  const text = $(element).text().trim();
  const html = $(element).html() || '';
  if (!text || !html) {
    return {
      ratio: 0,
      text,
      html
    };
  }

  return {
    ratio: text.length / html.length,
    text,
    html
  };
}

function readabilityExtract(html, url) {
  const dom = new JSDOM(html, { url });
  const reader = new Readability(dom.window.document);
  const result = reader.parse();

  if (!result?.textContent) {
    return null;
  }

  const cleanedText = cleanText(result.textContent);
  return {
    bodyText: cleanedText,
    sourceHtml: result.content || '',
    extractorUsed: 'readability'
  };
}

function cheerioExtract(html) {
  const $ = cheerio.load(html);
  NOISE_SELECTORS.forEach((selector) => $(selector).remove());

  const candidates = CONTENT_SELECTORS.flatMap((selector) => $(selector).toArray()).map((element) =>
    scoreNode($, element)
  );

  const best = candidates.sort((left, right) => right.ratio - left.ratio)[0];
  if (!best?.text) {
    return null;
  }

  return {
    bodyText: cleanText(best.text),
    sourceHtml: best.html,
    extractorUsed: 'cheerio'
  };
}

function fallbackExtract(html) {
  const root = parse(html);
  const body = root.querySelector('body');
  const rawText = body ? body.text : root.text;
  const sourceHtml = body ? body.innerHTML : html;

  return {
    bodyText: cleanText(rawText),
    sourceHtml,
    extractorUsed: 'fallback'
  };
}

function extractArticleContent(html, url) {
  const attempts = [
    () => readabilityExtract(html, url),
    () => cheerioExtract(html),
    () => fallbackExtract(html)
  ];

  let fallbackResult = null;

  for (const attempt of attempts) {
    const result = attempt();
    if (!result) {
      continue;
    }

    if (!fallbackResult) {
      fallbackResult = result;
    }

    if ((result.bodyText || '').length >= 200) {
      return result;
    }
  }

  return fallbackResult;
}

module.exports = {
  extractArticleContent
};

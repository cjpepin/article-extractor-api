const PAYWALL_CLASS_PATTERN =
  /(paywall|pay-wall|subscriber-only|premium-content|locked-content|metered-content|gate|hard-gate)/i;

function parseJsonLdItems(jsonLd) {
  if (!jsonLd) {
    return [];
  }

  return jsonLd.flatMap((item) => {
    if (Array.isArray(item)) {
      return item;
    }

    if (item && Array.isArray(item['@graph'])) {
      return item['@graph'];
    }

    return item ? [item] : [];
  });
}

function detectPaywall({ html, headers, jsonLd, bodyText }) {
  const headerValue = headers?.['x-paywall'];
  const hasHeader = typeof headerValue === 'string' && headerValue.toLowerCase() === 'true';
  const hasMeta = /<meta[^>]+name=["']paywall["'][^>]+content=["']true["']/i.test(html || '');
  const hasClassPattern = PAYWALL_CLASS_PATTERN.test(html || '');
  const hasJsonLdFlag = parseJsonLdItems(jsonLd).some((item) => {
    if (item?.isAccessibleForFree == null) {
      return false;
    }

    return String(item.isAccessibleForFree).toLowerCase() === 'false';
  });
  const hasShortBody = (bodyText || '').trim().length > 0 && (bodyText || '').trim().length < 200;

  return hasHeader || hasMeta || hasClassPattern || hasJsonLdFlag || hasShortBody;
}

module.exports = {
  detectPaywall
};

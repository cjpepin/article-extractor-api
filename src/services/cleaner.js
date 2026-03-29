function normalizeWhitespace(text) {
  return (text || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function looksLikeUiFragment(line) {
  const trimmed = line.trim();
  if (!trimmed) {
    return true;
  }

  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  const hasSentencePunctuation = /[.!?]["')\]]?$/.test(trimmed);
  return trimmed.length < 20 && wordCount < 4 && !hasSentencePunctuation;
}

function cleanText(text) {
  const normalized = normalizeWhitespace(text);
  const seen = new Set();
  const lines = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .filter((line) => !looksLikeUiFragment(line))
    .filter((line) => {
      if (seen.has(line)) {
        return false;
      }

      seen.add(line);
      return true;
    });

  return lines.join('\n').trim();
}

function countWords(text) {
  if (!text) {
    return 0;
  }

  return text.split(/\s+/).filter(Boolean).length;
}

module.exports = {
  cleanText,
  countWords,
  normalizeWhitespace
};

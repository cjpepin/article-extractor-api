const TurndownService = require('turndown');
const { parse } = require('node-html-parser');

const turndownService = new TurndownService({
  headingStyle: 'atx',
  bulletListMarker: '-'
});

function collapseMarkdown(text) {
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

function renderSimpleMarkdown(node) {
  if (node.nodeType === 3) {
    return node.rawText || '';
  }

  if (!node.tagName) {
    return node.childNodes.map(renderSimpleMarkdown).join('');
  }

  const tag = node.tagName.toLowerCase();
  const content = node.childNodes.map(renderSimpleMarkdown).join('').trim();

  if (!content && tag !== 'br') {
    return '';
  }

  if (/^h[1-6]$/.test(tag)) {
    const level = Number.parseInt(tag.slice(1), 10);
    return `${'#'.repeat(level)} ${content}\n\n`;
  }

  if (tag === 'strong' || tag === 'b') {
    return `**${content}**`;
  }

  if (tag === 'em' || tag === 'i') {
    return `*${content}*`;
  }

  if (tag === 'a') {
    const href = node.getAttribute('href') || '';
    return href ? `[${content}](${href})` : content;
  }

  if (tag === 'li') {
    return `- ${content}\n`;
  }

  if (tag === 'br') {
    return '\n';
  }

  if (tag === 'p') {
    return `${content}\n\n`;
  }

  if (tag === 'ul' || tag === 'ol') {
    return `${node.childNodes.map(renderSimpleMarkdown).join('')}\n`;
  }

  if (tag === 'blockquote') {
    return `${content
      .split('\n')
      .filter(Boolean)
      .map((line) => `> ${line}`)
      .join('\n')}\n\n`;
  }

  return `${content}${['div', 'section', 'article'].includes(tag) ? '\n\n' : ''}`;
}

function convertToMarkdown(html, extractorUsed) {
  if (!html) {
    return null;
  }

  if (extractorUsed === 'readability') {
    return collapseMarkdown(turndownService.turndown(html));
  }

  const root = parse(html);
  return collapseMarkdown(renderSimpleMarkdown(root));
}

module.exports = {
  convertToMarkdown
};

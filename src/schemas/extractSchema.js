const { z } = require('zod');

const requestSchema = z.object({
  url: z
    .string()
    .trim()
    .refine((value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch (error) {
        return false;
      }
    }, 'url must be a valid http or https URL'),
  include_summary: z.boolean().optional().default(true),
  include_markdown: z.boolean().optional().default(false)
});

const responseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    url: z.string().url(),
    canonical_url: z.string().url().nullable(),
    title: z.string().nullable(),
    author: z.string().nullable(),
    published_date: z.string().datetime({ offset: true }).nullable(),
    modified_date: z.string().datetime({ offset: true }).nullable(),
    description: z.string().nullable(),
    image_url: z.string().url().nullable(),
    domain: z.string(),
    language: z.string().nullable(),
    body_text: z.string(),
    body_markdown: z.string().nullable(),
    summary: z.string().nullable(),
    word_count: z.number().int().nonnegative(),
    reading_time_minutes: z.number().int().nonnegative(),
    tags: z.array(z.string()),
    is_paywalled: z.boolean()
  }),
  meta: z.object({
    extract_time_ms: z.number().nonnegative(),
    cached: z.boolean(),
    extractor_used: z.enum(['readability', 'cheerio', 'fallback'])
  })
});

module.exports = {
  requestSchema,
  responseSchema
};

const OpenAI = require('openai');
const config = require('../config/env');
const logger = require('./logger');

const client = config.openAiApiKey ? new OpenAI({ apiKey: config.openAiApiKey }) : null;

async function generateSummary(bodyText) {
  if (!client || !bodyText) {
    return null;
  }

  try {
    const response = await client.responses.create({
      model: 'gpt-4o-mini',
      input: [
        {
          role: 'system',
          content: [
            {
              type: 'input_text',
              text:
                'You are a precise summarizer. Given article text, return exactly 2 sentences that capture the core subject and main conclusion. Be specific, not generic. Return only the 2 sentences, no preamble, no labels.'
            }
          ]
        },
        {
          role: 'user',
          content: [
            {
              type: 'input_text',
              text: bodyText.slice(0, 3000)
            }
          ]
        }
      ]
    });

    const text = response.output_text?.trim() || null;
    return text || null;
  } catch (error) {
    logger.warn('summary_generation_failed', {
      message: error.message
    });
    return null;
  }
}

module.exports = {
  generateSummary
};

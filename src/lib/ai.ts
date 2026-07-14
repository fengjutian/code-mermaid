/**
 * DeepSeek API client — OpenAI-compatible chat completion.
 *
 * API key resolution (first found wins):
 *   1. options.apiKey parameter
 *   2. DEEPSEEK_API_KEY environment variable
 *   3. .omm/config.yaml deepseek.apiKey
 */

const DEFAULT_BASE_URL = 'https://api.deepseek.com/v1';
const DEFAULT_MODEL = 'deepseek-v4-pro';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  apiKey?: string;
  baseUrl?: string;
}

export async function chat(
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<string> {
  const apiKey =
    options.apiKey ||
    process.env.DEEPSEEK_API_KEY;

  if (!apiKey) {
    throw new Error(
      'DeepSeek API key not found. Set DEEPSEEK_API_KEY env var.',
    );
  }

  const baseUrl =
    options.baseUrl ||
    process.env.DEEPSEEK_BASE_URL ||
    DEFAULT_BASE_URL;

  const model =
    options.model ||
    process.env.DEEPSEEK_MODEL ||
    DEFAULT_MODEL;

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 8192,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`DeepSeek API error ${response.status}: ${errorBody}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('DeepSeek API returned empty response');
  }
  return content;
}

/** Attempt a chat call, retrying once on failure. */
export async function chatWithRetry(
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<string> {
  try {
    return await chat(messages, options);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`DeepSeek call failed, retrying… (${msg})\n`);
    return await chat(messages, { ...options, temperature: (options.temperature ?? 0.3) + 0.1 });
  }
}

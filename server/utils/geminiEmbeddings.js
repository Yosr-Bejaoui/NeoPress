import { GoogleGenAI } from '@google/genai';

export const EMBEDDING_MODEL = 'gemini-embedding-2';
export const EMBEDDING_DIMENSIONS = 768;

export const createEmbeddingClient = (
  apiKey,
  { onRetryAfter = () => {} } = {}
) =>
  new GoogleGenAI({
    apiKey,
    httpOptions: {
      fetch: async (input, init) => {
        const response = await globalThis.fetch(input, init);
        if (response.status === 429) {
          onRetryAfter(retryAfterMilliseconds(response.headers));
        }
        return response;
      }
    }
  });

export const prepareClusteringText = (text) =>
  `task: clustering | query: ${text}`;

const retryAfterMilliseconds = (headers) => {
  const retryAfterMs = headers.get('retry-after-ms');
  if (retryAfterMs !== null) {
    const milliseconds = Number(retryAfterMs);
    if (Number.isFinite(milliseconds) && milliseconds >= 0) return milliseconds;
  }

  const retryAfter = headers.get('retry-after');
  if (!retryAfter) return null;
  const seconds = Number(retryAfter);
  if (Number.isInteger(seconds) && seconds >= 0) return seconds * 1_000;

  const timestamp = Date.parse(retryAfter);
  return Number.isFinite(timestamp)
    ? Math.max(0, timestamp - Date.now())
    : null;
};

const getStatus = (error) =>
  Number(error?.status || error?.response?.status || error?.response?.statusCode) || null;

const retryable = (status) =>
  status === 429 || (status !== null && status >= 500 && status <= 599);

const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

export const embedTexts = async (
  client,
  texts,
  {
    onRequest = () => {},
    onRetry = () => {},
    getRetryAfterMs = () => null,
    maxAttempts = 5
  } = {}
) => {
  let lastStatus = null;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    onRequest();
    try {
      const response = await client.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: texts.map((text) => ({
          role: 'user',
          parts: [{ text: prepareClusteringText(text) }]
        })),
        config: { outputDimensionality: EMBEDDING_DIMENSIONS }
      });
      const vectors = response.embeddings?.map((embedding) => embedding.values);
      if (
        !vectors ||
        vectors.length !== texts.length ||
        vectors.some(
          (vector) =>
            !Array.isArray(vector) ||
            vector.length !== EMBEDDING_DIMENSIONS ||
            vector.some((value) => !Number.isFinite(value))
        )
      ) {
        throw new Error('Embedding response has an unexpected shape');
      }
      return vectors;
    } catch (error) {
      lastStatus = getStatus(error);
      if (!retryable(lastStatus) || attempt === maxAttempts - 1) {
        const safeError = new Error(
          `Embedding request failed${lastStatus ? ` with HTTP ${lastStatus}` : ''}`
        );
        safeError.name = 'EmbeddingApiError';
        safeError.status = lastStatus;
        throw safeError;
      }
      onRetry();
      const exponentialDelay = Math.min(60_000, 5_000 * (2 ** attempt));
      const retryAfterMs = Number(getRetryAfterMs());
      const delay = Number.isFinite(retryAfterMs) && retryAfterMs >= 0
        ? Math.max(exponentialDelay, retryAfterMs)
        : exponentialDelay;
      await wait(delay + Math.floor(Math.random() * 1_000));
    }
  }
  throw new Error('Embedding request failed');
};

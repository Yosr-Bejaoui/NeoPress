export const TELEGRAM_MAX_LENGTH = 4096;
export const ALERT_RATE_LIMIT_MS = 60 * 60 * 1000;

export const escapeTelegramHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const splitTelegramMessages = (blocks, maxLength = TELEGRAM_MAX_LENGTH) => {
  const chunks = [];
  let current = '';
  for (const block of blocks) {
    const piece = String(block ?? '');
    if (!piece) continue;
    const candidate = current ? `${current}\n\n${piece}` : piece;
    if (candidate.length <= maxLength) {
      current = candidate;
      continue;
    }
    if (current) {
      chunks.push(current);
      current = '';
    }
    if (piece.length <= maxLength) {
      current = piece;
    } else {
      // Fallback hard split for a single oversized block
      for (let i = 0; i < piece.length; i += maxLength) {
        chunks.push(piece.slice(i, i + maxLength));
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
};

export const sendTelegramMessage = async ({
  botToken,
  chatId,
  text,
  parseMode = 'HTML'
}) => {
  if (!botToken || !chatId) {
    throw new Error('TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are required');
  }
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: parseMode,
      link_preview_options: { is_disabled: true },
      disable_web_page_preview: true
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.ok !== true) {
    throw new Error(`Telegram sendMessage failed (HTTP ${response.status})`);
  }
  return data.result;
};

export const sendRateLimitedAlert = async ({
  AlertModel,
  workflow,
  text,
  botToken,
  chatId,
  now = new Date()
}) => {
  if (!botToken || !chatId) {
    console.warn('Alert skipped: TELEGRAM_BOT_TOKEN or TELEGRAM_ALERT_CHAT_ID not set.');
    return { sent: false, reason: 'missing_credentials' };
  }
  const cutoff = new Date(now.getTime() - ALERT_RATE_LIMIT_MS);
  const existing = await AlertModel.findOne({ workflow }).lean();
  if (existing && new Date(existing.lastAlertAt) > cutoff) {
    console.log(`Alert rate-limited for workflow "${workflow}" (sent within last hour).`);
    return { sent: false, reason: 'rate_limited' };
  }
  await sendTelegramMessage({ botToken, chatId, text });
  await AlertModel.updateOne(
    { workflow },
    { $set: { lastAlertAt: now } },
    { upsert: true }
  );
  console.log(`Alert sent for workflow "${workflow}".`);
  return { sent: true, reason: null };
};

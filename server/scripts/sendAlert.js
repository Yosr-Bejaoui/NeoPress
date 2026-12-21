import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Alert from '../models/Alert.js';
import { escapeTelegramHtml, sendRateLimitedAlert } from '../utils/telegram.js';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(serverDir, '.env') });

const run = async () => {
  const workflow = process.env.GITHUB_WORKFLOW || 'unknown-workflow';
  const serverUrl = process.env.GITHUB_SERVER_URL || 'https://github.com';
  const repo = process.env.GITHUB_REPOSITORY || '';
  const runId = process.env.GITHUB_RUN_ID || '';
  const runUrl =
    repo && runId ? `${serverUrl}/${repo}/actions/runs/${runId}` : '';

  if (!process.env.MONGODB_URI) {
    console.warn('Alert skipped: MONGODB_URI not set.');
    return;
  }

  const lines = [`⚠️ Workflow failed: <b>${escapeTelegramHtml(workflow)}</b>`];
  if (runUrl) lines.push(`<a href="${escapeTelegramHtml(runUrl)}">View run</a>`);

  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
  try {
    await sendRateLimitedAlert({
      AlertModel: Alert,
      workflow,
      text: lines.join('\n'),
      botToken: process.env.TELEGRAM_BOT_TOKEN,
      chatId: process.env.TELEGRAM_ALERT_CHAT_ID
    });
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((error) => {
  console.error(`Alert script error: ${error?.message || 'Unknown error'}`);
  process.exitCode = 1;
});
